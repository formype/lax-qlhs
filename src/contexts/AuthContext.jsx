import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { loginUser, requestNotificationPermission, setupForegroundPush, db } from '../lib/firebase';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

const AuthContext = createContext(null);

if (typeof window !== 'undefined') {
  setupForegroundPush();
}

let localSessionId = localStorage.getItem('qlhs_session_id');
if (!localSessionId) {
  localSessionId = Math.random().toString(36).substring(2) + Date.now().toString(36);
  localStorage.setItem('qlhs_session_id', localSessionId);
}

const getThemePrefsStorageKey = (userId) =>
  userId ? `qlhs_theme_dark_prefs_${userId}` : 'qlhs_theme_dark_prefs_guest';

const readStoredThemePrefs = (userId) => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(getThemePrefsStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (e) {
    console.warn('Error reading theme dark prefs:', e);
  }
  return {};
};

const writeStoredThemePrefs = (userId, prefs) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(getThemePrefsStorageKey(userId), JSON.stringify(prefs));
  } catch (e) {
    console.warn('Error writing theme dark prefs:', e);
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [systemConfig, setSystemConfig] = useState(() => ({
    latestVersion: '1.0.0',
    downloadLink: '',
    maintenanceMode: false,
    activeTheme: (typeof window !== 'undefined' && localStorage.getItem('qlhs_active_theme')) || 'default',
    otaEnabled: false,
    otaVersion: '',
    otaBuildId: '',
    otaBundleUrl: '',
    otaChecksum: '',
    otaNotes: '',
    otaRequestedAt: 0,
    otaRequestedBy: '',
    minNativeVersion: ''
  }));
  const [ic3AccessConfig, setIc3AccessConfig] = useState({
    allowedUserIds: [],
    allowedNames: [],
    revokedUserIds: [],
    revokedNames: []
  });
  const [themeDarkPrefs, setThemeDarkPrefs] = useState(() => {
    if (typeof window === 'undefined') return {};
    try {
      const storedUserRaw = localStorage.getItem('qlhs_user');
      const storedUser = storedUserRaw ? JSON.parse(storedUserRaw) : null;
      return readStoredThemePrefs(storedUser?.id);
    } catch {
      return readStoredThemePrefs(null);
    }
  });
  
  const isAppActiveRef = useRef(true);
  const currentRemoteSessionIdRef = useRef(null);
  const unsubscribeRef = useRef(null);
  const userRefState = useRef(null);

  useEffect(() => {
    const configDocRef = doc(db, 'settings', 'system_config');
    const unsubscribeConfig = onSnapshot(configDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const resolvedTheme = data.activeTheme || 'default';
        localStorage.setItem('qlhs_active_theme', resolvedTheme);
        setSystemConfig({
          latestVersion: data.latestVersion || '1.0.0',
          downloadLink: data.downloadLink || '',
          maintenanceMode: Boolean(data.maintenanceMode),
          activeTheme: resolvedTheme,
          otaEnabled: Boolean(data.otaEnabled),
          otaVersion: data.otaVersion || '',
          otaBuildId: data.otaBuildId || '',
          otaBundleUrl: data.otaBundleUrl || '',
          otaChecksum: data.otaChecksum || '',
          otaNotes: data.otaNotes || '',
          otaRequestedAt: Number(data.otaRequestedAt) || 0,
          otaRequestedBy: data.otaRequestedBy || '',
          minNativeVersion: data.minNativeVersion || ''
        });
      }
    }, (err) => {
      console.error("Lỗi khi theo dõi cấu hình hệ thống:", err);
    });

    const accessDocRef = doc(db, 'settings', 'ic3_schedule_access');
    const unsubscribeIc3Access = onSnapshot(accessDocRef, (docSnap) => {
      if (docSnap.exists()) {
        setIc3AccessConfig(docSnap.data());
      } else {
        setIc3AccessConfig({
          allowedUserIds: [],
          allowedNames: [],
          revokedUserIds: [],
          revokedNames: []
        });
      }
    }, (err) => {
      console.error("Lỗi khi theo dõi phân quyền TKB IC3:", err);
    });

    return () => {
      unsubscribeConfig();
      unsubscribeIc3Access();
    };
  }, []);

  // Keep ref synced with state to avoid stale closure in event listeners
  useEffect(() => {
    userRefState.current = user;
  }, [user]);

  const claimSession = async (userId) => {
     try {
       const userDoc = doc(db, 'users', userId);
       await updateDoc(userDoc, { currentActiveSession: localSessionId });
     } catch (e) {
       console.error("Lỗi khi giành session:", e);
     }
  };

  const handleStateChange = (isActive) => {
     isAppActiveRef.current = isActive;
     if (isActive && userRefState.current) {
        if (currentRemoteSessionIdRef.current !== localSessionId) {
            claimSession(userRefState.current.id);
        }
     }
  };

  useEffect(() => {
    const storedUser = localStorage.getItem('qlhs_user');
    if (storedUser) {
      let parsedUser = JSON.parse(storedUser);
      if (typeof parsedUser.role === 'string') {
        parsedUser.role = [parsedUser.role];
      } else if (!parsedUser.role) {
        parsedUser.role = [];
      }
      setUser(parsedUser);
      requestNotificationPermission(parsedUser.id);
    }
    setLoading(false);
    
    if (Capacitor.isNativePlatform()) {
      CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        handleStateChange(isActive);
      });
    } else {
      const visibilityHandler = () => {
         handleStateChange(!document.hidden);
      };
      window.addEventListener('visibilitychange', visibilityHandler);
      return () => {
         window.removeEventListener('visibilitychange', visibilityHandler);
      };
    }
  }, []); 

  useEffect(() => {
     if (!user) {
        if (unsubscribeRef.current) {
            unsubscribeRef.current();
            unsubscribeRef.current = null;
        }
        setThemeDarkPrefs(readStoredThemePrefs(null));
        return;
     }

     setThemeDarkPrefs(readStoredThemePrefs(user.id));
     
     if (isAppActiveRef.current) {
         claimSession(user.id);
     }
     
     const userDocRef = doc(db, 'users', user.id);
     const localCredentialsUpdatedAt = user.credentialsUpdatedAt || 0;

     unsubscribeRef.current = onSnapshot(userDocRef, (docSnap) => {
        if (docSnap.exists()) {
           const data = docSnap.data();
           currentRemoteSessionIdRef.current = data.currentActiveSession;

           if (data.themeDarkPrefs && typeof data.themeDarkPrefs === 'object') {
             setThemeDarkPrefs((prev) => {
               const merged = { ...prev, ...data.themeDarkPrefs };
               writeStoredThemePrefs(user.id, merged);
               return merged;
             });
           }
           
           if (data.credentialsUpdatedAt && data.credentialsUpdatedAt > localCredentialsUpdatedAt) {
               alert("Mật khẩu hoặc Thông tin cá nhân của bạn đã thay đổi! Vui lòng đăng nhập lại.");
               logout();
               return;
           }
           
           if (data.currentActiveSession && data.currentActiveSession !== localSessionId) {
               if (isAppActiveRef.current) {
                   alert("Tài khoản của bạn vừa được đăng nhập trên một thiết bị khác! Phiên đăng nhập hiện tại sẽ kết thúc.");
                   logout();
               }
           }
        }
     });
     
     return () => {
        if (unsubscribeRef.current) {
            unsubscribeRef.current();
            unsubscribeRef.current = null;
        }
     };
  }, [user?.id]); 

  const login = async (username, password) => {
    const res = await loginUser(username, password);
    if (res.success) {
      setUser(res.user);
      requestNotificationPermission(res.user.id);
      localStorage.setItem('qlhs_user', JSON.stringify(res.user));
    }
    return res;
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('qlhs_user');
  };

  const updateContextUser = (updatedData) => {
    if (user) {
      const newUser = { ...user, ...updatedData };
      setUser(newUser);
      localStorage.setItem('qlhs_user', JSON.stringify(newUser));
    }
  };

  const isMaintenanceMode = Boolean(systemConfig.maintenanceMode);
  const activeTheme = systemConfig.activeTheme || 'default';
  const isDarkMode = Boolean(themeDarkPrefs[activeTheme]);

  useEffect(() => {
    document.body.classList.toggle('theme-christmas', activeTheme === 'christmas');
    document.body.classList.toggle('theme-tet', activeTheme === 'tet');
    document.body.classList.toggle('dark', isDarkMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('darkMode', String(isDarkMode));
    }
  }, [activeTheme, isDarkMode]);

  const toggleDarkMode = () => {
    const next = !isDarkMode;
    setThemeDarkPrefs((prev) => {
      const updated = { ...prev, [activeTheme]: next };
      writeStoredThemePrefs(user?.id, updated);
      return updated;
    });
    if (user?.id) {
      updateDoc(doc(db, 'users', user.id), {
        [`themeDarkPrefs.${activeTheme}`]: next
      }).catch((err) => {
        console.warn('Không thể đồng bộ tùy chọn giao diện sáng/tối lên tài khoản:', err);
      });
    }
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      login, 
      logout, 
      updateContextUser,
      systemConfig,
      ic3AccessConfig,
      isMaintenanceMode,
      activeTheme,
      isDarkMode,
      toggleDarkMode
    }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

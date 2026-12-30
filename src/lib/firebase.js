import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { initializeApp } from 'firebase/app';
import { getMessaging, getToken, onMessage } from 'firebase/messaging';
import { getFirestore, collection, addDoc, getDocs, query, orderBy, Timestamp, where, doc, deleteDoc, updateDoc, setDoc, serverTimestamp, getDoc, writeBatch, onSnapshot, limit, arrayUnion, startAfter, deleteField } from 'firebase/firestore';
import { 
  sanitizeText, 
  sanitizeUsername, 
  sanitizeDate, 
  validateViolationPayload, 
  validateUserAccountPayload, 
  validateImageBase64 
} from './sanitizer.js';
import { hashPassword, verifyPassword } from './crypto.js';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBwXa8K6417vl6aIF1vig3GVkfXgV5Ju6c",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "viphamhs.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "viphamhs",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "viphamhs.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "117208625100",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:117208625100:web:517913f5db05985b72f769",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-E5M207LRCD"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

export let messaging = null;
if (typeof window !== 'undefined') {
  try {
    messaging = getMessaging(app);
  } catch(e) {
    console.error('Firebase messaging not supported', e);
  }
}

export const COLLECTIONS = {
  USERS: 'users',
  STUDENTS: 'students',
  TEACHERS: 'teachers',
  CLASSES: 'classes',
  EXTRA_CLASSES: 'extraClasses',
  EXTRA_CLASS_STUDENTS: 'extraClassStudents',
  LINKED_SUBJECTS: 'linkedSubjects',
  LINKED_CLASS_STUDENTS: 'linkedClassStudents',
  VIOLATIONS: 'violations',
  CONFIG: 'config',
  VIOLATION_RULES: 'violationRules',
  DISCIPLINARY_ACTIONS: 'disciplinaryActions',
  ATTENDANCE: 'attendance',
  EXTRA_CLASS_ATTENDANCE: 'extraClassAttendance',
  NOTIFICATIONS: 'notifications',
  DAILY_LOGS: 'dailyLogs',
  SYSTEM_CONFIG: 'system_config',
  CLASS_SANITATION: 'classSanitation',
  WEEKLY_EMULATION: 'weeklyEmulations',
  ANNOUNCEMENTS: 'app_announcements',
  EXTRA_CLASS_SCHEDULES: 'extraClassSchedules',
  IC3_SCHEDULES: 'ic3Schedules'
};

// --- CACHE SYSTEM (Để tiết kiệm Firebase Read) ---
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days cho dữ liệu tĩnh

// In-memory cache for server metadata to prevent redundant Firestore calls on same page
let memoryCacheMetadata = { data: null, timestamp: 0 };

export const getSystemCacheMetadata = async (force = false) => {
  if (!force && memoryCacheMetadata.data && (Date.now() - memoryCacheMetadata.timestamp < 30000)) {
    return memoryCacheMetadata.data;
  }
  try {
    const docRef = doc(db, COLLECTIONS.SYSTEM_CONFIG, 'cache_metadata');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      memoryCacheMetadata = { data: snap.data(), timestamp: Date.now() };
      return memoryCacheMetadata.data;
    }
  } catch (e) {
    console.warn('Could not read cache metadata, using local cache fallback', e);
  }
  return memoryCacheMetadata.data || null;
};

export const updateSystemCacheMetadata = async (field) => {
  try {
    const now = Date.now();
    const docRef = doc(db, COLLECTIONS.SYSTEM_CONFIG, 'cache_metadata');
    await setDoc(docRef, { [field]: now }, { merge: true });
    if (!memoryCacheMetadata.data) memoryCacheMetadata.data = {};
    memoryCacheMetadata.data[field] = now;
    memoryCacheMetadata.timestamp = now;
  } catch (e) {
    console.warn('Could not update cache metadata:', e);
  }
};

const getLocalCache = (key, minTimestamp = 0) => {
  try {
    const cached = localStorage.getItem(key);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (minTimestamp && parsed.timestamp && parsed.timestamp < minTimestamp) {
        return null;
      }
      if (Date.now() - parsed.timestamp < CACHE_TTL) {
        return parsed.data;
      }
    }
  } catch (e) {
    console.error('Error reading localStorage cache', e);
  }
  return null;
};

const setLocalCache = (key, data, timestamp = Date.now()) => {
  try {
    localStorage.setItem(key, JSON.stringify({ data, timestamp }));
  } catch (e) {
    console.error('Error writing localStorage cache', e);
  }
};

const updateStudentInLocalCache = (studentId, updateData) => {
  try {
    const cached = localStorage.getItem('qlhs_cache_students');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed.data)) {
        parsed.data = parsed.data.map(s => s.id === studentId ? { ...s, ...updateData } : s);
        parsed.timestamp = Date.now();
        localStorage.setItem('qlhs_cache_students', JSON.stringify(parsed));
      }
    }
  } catch (e) {
    console.error('Error updating local student cache', e);
  }
};

const removeStudentFromLocalCache = (studentId) => {
  try {
    const cached = localStorage.getItem('qlhs_cache_students');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed.data)) {
        parsed.data = parsed.data.filter(s => s.id !== studentId);
        parsed.timestamp = Date.now();
        localStorage.setItem('qlhs_cache_students', JSON.stringify(parsed));
      }
    }
  } catch (e) {
    console.error('Error removing student from local cache', e);
  }
};

const addStudentToLocalCache = (newStudent) => {
  try {
    const cached = localStorage.getItem('qlhs_cache_students');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed.data)) {
        parsed.data.push(newStudent);
        parsed.data.sort((a, b) => (a.mahs || '').localeCompare(b.mahs || ''));
        parsed.timestamp = Date.now();
        localStorage.setItem('qlhs_cache_students', JSON.stringify(parsed));
      }
    }
  } catch (e) {
    console.error('Error adding student to local cache', e);
  }
};

const updateClassInLocalCache = (classId, updates) => {
  try {
    const cached = localStorage.getItem('qlhs_cache_classes');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed.data)) {
        parsed.data = parsed.data.map(c => c.id === classId ? { ...c, ...updates } : c);
        parsed.timestamp = Date.now();
        localStorage.setItem('qlhs_cache_classes', JSON.stringify(parsed));
      }
    }
  } catch (e) {
    console.error('Error updating local class cache', e);
  }
};

const removeClassFromLocalCache = (classId) => {
  try {
    const cached = localStorage.getItem('qlhs_cache_classes');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed.data)) {
        parsed.data = parsed.data.filter(c => c.id !== classId);
        parsed.timestamp = Date.now();
        localStorage.setItem('qlhs_cache_classes', JSON.stringify(parsed));
      }
    }
  } catch (e) {
    console.error('Error removing class from local cache', e);
  }
};

const addClassToLocalCache = (newClass) => {
  try {
    const cached = localStorage.getItem('qlhs_cache_classes');
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed.data)) {
        parsed.data.push(newClass);
        parsed.data.sort((a, b) => (a.tenlop || '').localeCompare(b.tenlop || ''));
        parsed.timestamp = Date.now();
        localStorage.setItem('qlhs_cache_classes', JSON.stringify(parsed));
      }
    }
  } catch (e) {
    console.error('Error adding class to local cache', e);
  }
};

export const clearAppCache = () => {
  localStorage.removeItem('qlhs_cache_students');
  localStorage.removeItem('qlhs_cache_classes');
  localStorage.removeItem('qlhs_cache_settings');
  localStorage.removeItem('qlhs_cache_violationTypes');
  memoryCacheMetadata = { data: null, timestamp: 0 };
};

// --- USERS / AUTH ---
export const loginUser = async (rawUsername, rawPassword) => {
  try {
    const cleanRaw = String(rawUsername || '').trim();
    const username = sanitizeUsername(cleanRaw);
    const password = typeof rawPassword === 'string' ? rawPassword.trim().substring(0, 100) : '';

    if (!cleanRaw || !password) {
      return { success: false, message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu hợp lệ.' };
    }

    let userDoc = null;
    let userData = null;
    let userId = null;

    // 1. Try querying by sanitized lowercase username
    if (username) {
      const q = query(
        collection(db, COLLECTIONS.USERS),
        where("username", "==", username)
      );
      const querySnapshot = await getDocs(q);
      if (!querySnapshot.empty) {
        userDoc = querySnapshot.docs[0];
        userData = userDoc.data();
        userId = userDoc.id;
      }
    }

    // 2. If not found, try querying by raw username (case-sensitive)
    if (!userDoc && cleanRaw) {
      const qRaw = query(
        collection(db, COLLECTIONS.USERS),
        where("username", "==", cleanRaw)
      );
      const rawSnapshot = await getDocs(qRaw);
      if (!rawSnapshot.empty) {
        userDoc = rawSnapshot.docs[0];
        userData = userDoc.data();
        userId = userDoc.id;
      }
    }

    // 3. If still not found, try fetching doc directly by ID
    if (!userDoc) {
      try {
        const docRef = doc(db, COLLECTIONS.USERS, cleanRaw);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          userDoc = snap;
          userData = snap.data();
          userId = snap.id;
        }
      } catch (err) {
        // ignore
      }
    }

    // 4. Fallback: search all users (handles legacy accounts or case-insensitive matches)
    if (!userDoc) {
      const allUsersSnap = await getDocs(collection(db, COLLECTIONS.USERS));
      const targetClean = cleanRaw.toLowerCase();
      const matched = allUsersSnap.docs.find(d => {
        const u = d.data();
        const uName = String(u.username || u.userName || u.taiKhoan || d.id || '').toLowerCase().trim();
        return uName === targetClean || (username && uName === username);
      });
      if (matched) {
        userDoc = matched;
        userData = matched.data();
        userId = matched.id;
      }
    }

    if (!userDoc || !userData) {
      return { success: false, message: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
    }

    // Cryptographically verify password (supports modern salt-hash & legacy plain)
    const { isValid, needsUpgrade } = await verifyPassword(password, userData.password);
    if (!isValid) {
      return { success: false, message: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
    }

    // Silent upgrade legacy plaintext passwords to salted hash and ensure username field is present
    try {
      const updates = {};
      if (needsUpgrade) {
        updates.password = await hashPassword(password);
      }
      if (!userData.username && username) {
        updates.username = username;
      }
      if (Object.keys(updates).length > 0) {
        await updateDoc(doc(db, COLLECTIONS.USERS, userId), updates);
      }
    } catch (upgradeErr) {
      console.warn("Silent user upgrade failed:", upgradeErr);
    }

    let roles = Array.isArray(userData.role) ? userData.role : (userData.role ? [userData.role] : []);
    
    let teacherClass = null;
    if (roles.includes('giaovien')) {
      const classQ = query(collection(db, COLLECTIONS.CLASSES), where("homeroomTeacherId", "==", userId));
      const classSnap = await getDocs(classQ);
      if (!classSnap.empty) {
        teacherClass = classSnap.docs[0].data().tenlop;
      }
    }

    // Strip password from returned user object for zero-leakage security
    const { password: _pwd, ...safeUserData } = userData;

    return { 
      success: true, 
      user: {
        ...safeUserData,
        id: userId,
        username: userData.username || username || cleanRaw,
        role: roles, 
        blockedPages: userData.blockedPages || [],
        teacherClass: teacherClass
      }  
    };
  } catch (error) {
    console.error("Login Error:", error);
    return { success: false, message: 'Lỗi kết nối khi đăng nhập.' };
  }
};

export const fetchUsers = async () => {
  try {
    const q = query(collection(db, COLLECTIONS.USERS));
    const querySnapshot = await getDocs(q);
    const users = [];
    querySnapshot.forEach((doc) => {
      const d = doc.data();
      const roles = Array.isArray(d.role) ? d.role : (d.role ? [d.role] : []);
      // Strip password from returned list
      const { password: _pwd, ...safeUserData } = d;
      // Plain text username only - never use doc.id hash
      const rawUsername = d.username || d.userName || d.taiKhoan || '';
      const resolvedUsername = (rawUsername && rawUsername !== doc.id) ? String(rawUsername).trim() : '';
      const resolvedFullName = d.fullName || d.name || d.hoten || resolvedUsername || 'Người dùng';
      users.push({ 
        id: doc.id, 
        ...safeUserData, 
        username: resolvedUsername,
        fullName: resolvedFullName,
        role: roles 
      });
    });
    return users;
  } catch (error) {
    console.error("Fetch Users Error:", error);
    return [];
  }
};

export const addUser = async (userData) => {
  try {
    // Validate & sanitize account data
    const validation = validateUserAccountPayload(userData, true);
    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }
    const cleanUserData = {
      ...userData,
      ...validation.sanitized
    };

    // Hash password if provided
    if (cleanUserData.password) {
      cleanUserData.password = await hashPassword(cleanUserData.password);
    }

    // Check if username already exists
    const q = query(collection(db, COLLECTIONS.USERS), where("username", "==", cleanUserData.username));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      return { success: false, error: 'Tên đăng nhập đã tồn tại.' };
    }
    const docRef = await addDoc(collection(db, COLLECTIONS.USERS), cleanUserData);
    return { success: true, id: docRef.id };
  } catch (error) {
    console.error("Add User Error:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const deleteUser = async (userId) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.USERS, userId));
    return { success: true };
  } catch (error) {
    console.error("Delete User Error:", error);
    return { success: false, error };
  }
};

export const updateUserAccount = async (userId, updates) => {
  try {
    const validation = validateUserAccountPayload(updates, false);
    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }
    const cleanUpdates = {
      ...updates,
      ...validation.sanitized
    };

    // Check username uniqueness if username is being changed
    if (cleanUpdates.username) {
      const q = query(collection(db, COLLECTIONS.USERS), where("username", "==", cleanUpdates.username));
      const snap = await getDocs(q);
      const conflict = snap.docs.find(d => d.id !== userId);
      if (conflict) {
        return { success: false, error: 'Tên đăng nhập này đã được sử dụng bởi tài khoản khác.' };
      }
    }

    // If password is being updated, hash it before writing to Firestore
    if (cleanUpdates.password) {
      cleanUpdates.password = await hashPassword(cleanUpdates.password);
    }

    const userRef = doc(db, COLLECTIONS.USERS, userId);
    await updateDoc(userRef, cleanUpdates);
    
    // Check if fullName is updated
    if (cleanUpdates.fullName !== undefined) {
      const qClass = query(collection(db, COLLECTIONS.CLASSES), where("homeroomTeacherId", "==", userId));
      const snap = await getDocs(qClass);
      if (!snap.empty) {
        const batchOp = writeBatch(db);
        snap.forEach(d => {
          batchOp.update(d.ref, { homeroomTeacherName: cleanUpdates.fullName || cleanUpdates.username || 'Giáo viên' });
        });
        await batchOp.commit();
      }
    }
    
    return { success: true };
  } catch (error) {
    console.error("Update User Error:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const changeUserPassword = async (userId, currentPassword, newPassword) => {
  try {
    const userRef = doc(db, COLLECTIONS.USERS, userId);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      return { success: false, error: 'Không tìm thấy thông tin tài khoản.' };
    }
    const userData = userSnap.data();

    // Verify current password
    const { isValid } = await verifyPassword(currentPassword, userData.password);
    if (!isValid) {
      return { success: false, error: 'Mật khẩu hiện tại không đúng!' };
    }

    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'Mật khẩu mới phải từ 6 ký tự trở lên!' };
    }

    const newHashedPassword = await hashPassword(newPassword);
    await updateDoc(userRef, {
      password: newHashedPassword,
      credentialsUpdatedAt: Date.now()
    });

    return { success: true };
  } catch (error) {
    console.error("Change Password Error:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const getUserByUsername = async (username) => {
  try {
    const q = query(
      collection(db, COLLECTIONS.USERS),
      where("username", "==", username)
    );
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
      const d = querySnapshot.docs[0].data();
      const roles = Array.isArray(d.role) ? d.role : (d.role ? [d.role] : []);
      // Strip password from returned user
      const { password: _pwd, ...safeUserData } = d;
      return { success: true, id: querySnapshot.docs[0].id, ...safeUserData, role: roles };
    }
    return { success: false };
  } catch (error) {
    return { success: false, error };
  }
};

// --- CLASSES ---
export const fetchClasses = async (grade, forceRefresh = false) => {
  try {
    let minTimestamp = 0;
    if (!grade && !forceRefresh) {
      const metadata = await getSystemCacheMetadata();
      if (metadata && metadata.classes_updated_at) {
        minTimestamp = metadata.classes_updated_at;
      }
      const cached = getLocalCache('qlhs_cache_classes', minTimestamp);
      if (cached) return cached;
    }

    let q = collection(db, COLLECTIONS.CLASSES);
    if (grade) {
      q = query(q, where("khoi", "==", grade));
    }
    const querySnapshot = await getDocs(q);
    const classes = [];
    querySnapshot.forEach((doc) => {
      classes.push({ id: doc.id, ...doc.data() });
    });
    
    const sorted = classes.sort((a, b) => a.tenlop.localeCompare(b.tenlop));
    
    if (!grade) {
      setLocalCache('qlhs_cache_classes', sorted);
    }
    
    return sorted;
  } catch (error) {
    console.error("Error fetching classes:", error);
    return [];
  }
};

export const addClass = async (classData) => {
  try {
    const docRef = await addDoc(collection(db, COLLECTIONS.CLASSES), classData);
    
    if (classData.homeroomTeacherId) {
      await updateDoc(doc(db, COLLECTIONS.USERS, classData.homeroomTeacherId), {
        teacherClass: classData.tenlop
      });
    }

    addClassToLocalCache({ id: docRef.id, ...classData });
    updateSystemCacheMetadata('classes_updated_at');

    return { success: true, id: docRef.id };
  } catch (error) {
    console.error("Error adding class:", error);
    return { success: false, error };
  }
};

export const deleteClass = async (classId) => {
  try {
    const classRef = doc(db, COLLECTIONS.CLASSES, classId);
    const oldClassSnap = await getDoc(classRef);
    if (oldClassSnap.exists()) {
      const oldClass = oldClassSnap.data();
      if (oldClass.homeroomTeacherId) {
        await updateDoc(doc(db, COLLECTIONS.USERS, oldClass.homeroomTeacherId), {
          teacherClass: null
        });
      }
    }
    await deleteDoc(classRef);

    removeClassFromLocalCache(classId);
    updateSystemCacheMetadata('classes_updated_at');

    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

export const updateClass = async (classId, updates) => {
  try {
    const classRef = doc(db, COLLECTIONS.CLASSES, classId);
    const oldClassSnap = await getDoc(classRef);
    const oldClass = oldClassSnap.exists() ? oldClassSnap.data() : null;

    await updateDoc(classRef, updates);

    const oldTeacherId = oldClass?.homeroomTeacherId;
    const newTeacherId = updates.homeroomTeacherId !== undefined ? updates.homeroomTeacherId : oldTeacherId;
    const newTenlop = updates.tenlop !== undefined ? updates.tenlop : (oldClass?.tenlop || '');

    if (oldTeacherId && oldTeacherId !== newTeacherId) {
      await updateDoc(doc(db, COLLECTIONS.USERS, oldTeacherId), { teacherClass: null });
    }
    
    if (newTeacherId) {
      await updateDoc(doc(db, COLLECTIONS.USERS, newTeacherId), { teacherClass: newTenlop });
    }

    updateClassInLocalCache(classId, updates);
    updateSystemCacheMetadata('classes_updated_at');

    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

// --- SHARED NAMED-ITEM COLLECTION HELPERS ---
const fetchNamedCollection = async (collectionName, nameField) => {
  try {
    const q = query(collection(db, collectionName), orderBy('createdAt', 'desc'));
    const querySnapshot = await getDocs(q);
    const list = [];
    querySnapshot.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    return list;
  } catch (error) {
    try {
      const snap = await getDocs(collection(db, collectionName));
      const list = [];
      snap.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      return list.sort((a, b) => (a[nameField] || a.name || '').localeCompare(b[nameField] || b.name || ''));
    } catch (e) {
      console.error(`Error fetching ${collectionName}:`, e);
      return [];
    }
  }
};

const normalizeNamedItemText = (value) =>
  sanitizeText(value || '', 100).normalize('NFC').replace(/\s+/g, ' ').trim();

const normalizeNamedKey = (value) =>
  normalizeNamedItemText(value).toLowerCase();

const addNamedCollectionItem = async (collectionName, nameField, itemData, labels) => {
  try {
    const rawName = typeof itemData === 'string' ? itemData : (itemData?.[nameField] || itemData?.name || '');
    const name = normalizeNamedItemText(rawName);
    if (!name) {
      return { success: false, error: labels.emptyError };
    }

    const existing = await fetchNamedCollection(collectionName, nameField);
    const key = name.toLowerCase();
    const isDuplicate = existing.some(c => normalizeNamedKey(c[nameField] || c.name) === key);
    if (isDuplicate) {
      return { success: false, error: `${labels.itemTitle} "${name}" đã tồn tại.` };
    }

    const docData = {
      [nameField]: name,
      name,
      createdBy: sanitizeText(typeof itemData === 'object' ? (itemData?.createdBy || 'Admin') : 'Admin', 100),
      createdAt: serverTimestamp()
    };

    const docRef = await addDoc(collection(db, collectionName), docData);
    return { success: true, id: docRef.id };
  } catch (error) {
    console.error(`Error adding ${collectionName}:`, error);
    return { success: false, error: error.message || error.toString() };
  }
};

const updateNamedCollectionItem = async (collectionName, id, nameField, newName, labels) => {
  try {
    const cleanName = normalizeNamedItemText(newName);
    if (!cleanName) {
      return { success: false, error: labels.emptyError };
    }

    const existing = await fetchNamedCollection(collectionName, nameField);
    const key = cleanName.toLowerCase();
    const isDuplicate = existing.some(c => c.id !== id && normalizeNamedKey(c[nameField] || c.name) === key);
    if (isDuplicate) {
      return { success: false, error: `${labels.duplicatePrefix} "${cleanName}" đã tồn tại.` };
    }

    const docRef = doc(db, collectionName, id);
    await updateDoc(docRef, {
      [nameField]: cleanName,
      name: cleanName,
      updatedAt: serverTimestamp()
    });
    return { success: true };
  } catch (error) {
    console.error(`Error updating ${collectionName}:`, error);
    return { success: false, error: error.message || error.toString() };
  }
};

const deleteNamedCollectionItem = async (collectionName, id) => {
  try {
    await deleteDoc(doc(db, collectionName, id));
    return { success: true };
  } catch (error) {
    console.error(`Error deleting ${collectionName}:`, error);
    return { success: false, error: error.message || error.toString() };
  }
};

// --- EXTRA CLASSES (LỚP NGOẠI KHÓA) ---
export const fetchExtraClasses = () =>
  fetchNamedCollection(COLLECTIONS.EXTRA_CLASSES, 'tenlopngoaikhoa');

export const addExtraClass = (classData) =>
  addNamedCollectionItem(COLLECTIONS.EXTRA_CLASSES, 'tenlopngoaikhoa', classData, {
    emptyError: 'Vui lòng nhập tên lớp ngoại khóa.',
    itemTitle: 'Lớp ngoại khóa'
  });

export const updateExtraClass = (id, newName) =>
  updateNamedCollectionItem(COLLECTIONS.EXTRA_CLASSES, id, 'tenlopngoaikhoa', newName, {
    emptyError: 'Vui lòng nhập tên lớp ngoại khóa.',
    duplicatePrefix: 'Tên lớp ngoại khóa'
  });

export const deleteExtraClass = (id) =>
  deleteNamedCollectionItem(COLLECTIONS.EXTRA_CLASSES, id);

// --- LINKED SUBJECTS (CHƯƠNG TRÌNH LIÊN KẾT) ---
export const fetchLinkedSubjects = () =>
  fetchNamedCollection(COLLECTIONS.LINKED_SUBJECTS, 'tenmonhoc');

export const addLinkedSubject = (subjectData) =>
  addNamedCollectionItem(COLLECTIONS.LINKED_SUBJECTS, 'tenmonhoc', subjectData, {
    emptyError: 'Vui lòng nhập tên lớp liên kết.',
    itemTitle: 'Lớp liên kết'
  });

export const updateLinkedSubject = (id, newName) =>
  updateNamedCollectionItem(COLLECTIONS.LINKED_SUBJECTS, id, 'tenmonhoc', newName, {
    emptyError: 'Vui lòng nhập tên lớp liên kết.',
    duplicatePrefix: 'Tên lớp liên kết'
  });

export const deleteLinkedSubject = (id) =>
  deleteNamedCollectionItem(COLLECTIONS.LINKED_SUBJECTS, id);

// --- EXTRA CLASS SCHEDULES (TKB NGOẠI KHÓA) ---
export const getExtraScheduleMeta = async () => {
  try {
    const snap = await getDoc(doc(db, 'settings', 'extra_schedule_meta'));
    if (snap.exists()) {
      return {
        title: 'THỜI KHÓA BIỂU CÂU LẠC BỘ NGOẠI KHÓA NĂM HỌC: 2026 - 2027',
        effectiveDate: 'Áp dụng từ 05/10/2026',
        ...snap.data()
      };
    }
    return {
      title: 'THỜI KHÓA BIỂU CÂU LẠC BỘ NGOẠI KHÓA NĂM HỌC: 2026 - 2027',
      effectiveDate: 'Áp dụng từ 05/10/2026'
    };
  } catch (error) {
    console.error("Error getting extra schedule meta:", error);
    return {
      title: 'THỜI KHÓA BIỂU CÂU LẠC BỘ NGOẠI KHÓA NĂM HỌC: 2026 - 2027',
      effectiveDate: 'Áp dụng từ 05/10/2026'
    };
  }
};

export const updateExtraScheduleMeta = async ({ title, effectiveDate }) => {
  try {
    await setDoc(doc(db, 'settings', 'extra_schedule_meta'), {
      title: sanitizeText(title || '', 200).trim(),
      effectiveDate: sanitizeText(effectiveDate || '', 120).trim(),
      updatedAt: Date.now()
    }, { merge: true });
    return { success: true };
  } catch (error) {
    console.error("Error updating extra schedule meta:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const listenToExtraClassSchedules = (callback) => {
  const colRef = collection(db, COLLECTIONS.EXTRA_CLASS_SCHEDULES);
  return onSnapshot(colRef, (snap) => {
    const list = [];
    snap.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    list.sort((a, b) => {
      const orderA = Number(a.order) || 999999;
      const orderB = Number(b.order) || 999999;
      if (orderA !== orderB) return orderA - orderB;
      return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
    });
    callback(list);
  }, (error) => {
    console.error("Error listening to extra class schedules:", error);
  });
};

const normalizeScheduleSlots = (scheduleObj = {}) => ({
  thu2: sanitizeText(scheduleObj.thu2 || '', 40).trim(),
  thu3: sanitizeText(scheduleObj.thu3 || '', 40).trim(),
  thu4: sanitizeText(scheduleObj.thu4 || '', 40).trim(),
  thu5: sanitizeText(scheduleObj.thu5 || '', 40).trim(),
  thu6: sanitizeText(scheduleObj.thu6 || '', 40).trim()
});

export const addExtraClassSchedule = async (scheduleData) => {
  try {
    const subjectName = sanitizeText(scheduleData.subjectName || scheduleData.extraClassName || '', 150).trim();
    if (!subjectName) {
      return { success: false, error: 'Vui lòng nhập hoặc chọn tên môn học / lớp ngoại khóa.' };
    }

    const schedule = normalizeScheduleSlots(scheduleData.schedule || {});
    const rawCount = scheduleData.studentCount;
    const studentCount = (rawCount === '' || rawCount === null || rawCount === undefined)
      ? null
      : Math.max(0, Number(rawCount) || 0);

    const payload = {
      order: Number(scheduleData.order) || Date.now(),
      extraClassId: String(scheduleData.extraClassId || ''),
      subjectName,
      studentCount,
      schedule,
      location: sanitizeText(scheduleData.location || '', 120).trim(),
      note: sanitizeText(scheduleData.note || '', 250).trim(),
      createdBy: sanitizeText(scheduleData.createdBy || 'Admin', 100),
      createdAt: Date.now()
    };

    const docRef = await addDoc(collection(db, COLLECTIONS.EXTRA_CLASS_SCHEDULES), payload);
    return { success: true, id: docRef.id, data: { id: docRef.id, ...payload } };
  } catch (error) {
    console.error("Error adding extra class schedule:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const updateExtraClassSchedule = async (id, scheduleData) => {
  try {
    const subjectName = sanitizeText(scheduleData.subjectName || scheduleData.extraClassName || '', 150).trim();
    if (!subjectName) {
      return { success: false, error: 'Vui lòng nhập hoặc chọn tên môn học / lớp ngoại khóa.' };
    }

    const schedule = normalizeScheduleSlots(scheduleData.schedule || {});
    const rawCount = scheduleData.studentCount;
    const studentCount = (rawCount === '' || rawCount === null || rawCount === undefined)
      ? null
      : Math.max(0, Number(rawCount) || 0);

    const payload = {
      order: Number(scheduleData.order) || 1,
      extraClassId: String(scheduleData.extraClassId || ''),
      subjectName,
      studentCount,
      schedule,
      location: sanitizeText(scheduleData.location || '', 120).trim(),
      note: sanitizeText(scheduleData.note || '', 250).trim(),
      updatedAt: Date.now()
    };

    await updateDoc(doc(db, COLLECTIONS.EXTRA_CLASS_SCHEDULES, id), payload);
    return { success: true };
  } catch (error) {
    console.error("Error updating extra class schedule:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const deleteExtraClassSchedule = async (id) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.EXTRA_CLASS_SCHEDULES, id));
    return { success: true };
  } catch (error) {
    console.error("Error deleting extra class schedule:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

// --- EXTRA CLASS STUDENTS (HỌC SINH LỚP NGOẠI KHÓA) ---
export const compareClassNames = (classA, classB) => {
  const strA = (classA || '').trim();
  const strB = (classB || '').trim();
  if (!strA && !strB) return 0;
  if (!strA) return 1;
  if (!strB) return -1;

  // Match pattern like "6/1", "10/2", "6A", etc.
  const regex = /(\d+)[^0-9]+(\d+)/;
  const matchA = strA.match(regex);
  const matchB = strB.match(regex);

  if (matchA && matchB) {
    const num1A = parseInt(matchA[1], 10);
    const num1B = parseInt(matchB[1], 10);
    if (num1A !== num1B) return num1A - num1B;

    const num2A = parseInt(matchA[2], 10);
    const num2B = parseInt(matchB[2], 10);
    if (num2A !== num2B) return num2A - num2B;
  }

  return strA.localeCompare(strB, 'vi', { numeric: true, sensitivity: 'base' });
};

export const compareMahs = (mahsA, mahsB) => {
  const strA = (mahsA || '').trim();
  const strB = (mahsB || '').trim();
  if (!strA && !strB) return 0;
  if (!strA) return 1;
  if (!strB) return -1;
  return strA.localeCompare(strB, 'vi', { numeric: true, sensitivity: 'base' });
};

export const sortExtraClassStudents = (students) => {
  return [...students].sort((a, b) => {
    const classComp = compareClassNames(a.tenlop || a.lop || '', b.tenlop || b.lop || '');
    if (classComp !== 0) return classComp;
    return compareMahs(a.mahs, b.mahs);
  });
};

// --- SHARED CLASS-STUDENTS ENROLLMENT HELPERS ---
const fetchAllClassEnrollments = async (collectionName) => {
  try {
    const snap = await getDocs(collection(db, collectionName));
    const list = [];
    snap.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    return sortExtraClassStudents(list);
  } catch (error) {
    console.error(`Error fetching all enrollments from ${collectionName}:`, error);
    return [];
  }
};

const fetchClassEnrollmentsByClass = async (collectionName, idField, classId) => {
  try {
    if (!classId) return [];
    const q = query(collection(db, collectionName), where(idField, '==', classId));
    const snap = await getDocs(q);
    const list = [];
    snap.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    return sortExtraClassStudents(list);
  } catch (error) {
    console.error(`Error fetching enrollments from ${collectionName}:`, error);
    return [];
  }
};

export const extractGradeNumber = (value) => {
  const str = String(value || '').trim();
  if (!str) return '';
  const match = str.match(/(\d+)/);
  return match ? match[1] : '';
};

// Parse `<Khối>-<Tên lớp>-<Thứ tự lớp>` (e.g. `6-TA-1` -> { grade: '6', classGroupName: 'TA' })
export const parseLinkedClassParts = (rawName) => {
  const clean = String(rawName || '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!clean) return { grade: '', classGroupName: '' };

  const parts = clean.split('-').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const gradeMatch = parts[0].match(/^(?:khối\s*)?(\d+)$/i);
    if (gradeMatch) {
      const rest = parts.length >= 3 ? parts.slice(1, parts.length - 1) : parts.slice(1);
      return {
        grade: gradeMatch[1],
        classGroupName: rest.join('-').trim()
      };
    }
  }
  return {
    grade: '',
    classGroupName: clean
  };
};

const addStudentsToClassCollection = async ({
  collectionName,
  idField,
  nameField,
  classId,
  className,
  studentsList,
  createdBy = 'Admin',
  enforceSingleClass = true,
  enforceLinkedRules = false
}) => {
  try {
    if (!classId || !studentsList || studentsList.length === 0) {
      return { success: false, error: 'Dữ liệu không hợp lệ.' };
    }

    const existingMap = new Map();
    const existingListMap = new Map();
    if (enforceSingleClass || enforceLinkedRules) {
      const existingSnap = await getDocs(collection(db, collectionName));
      existingSnap.forEach((docSnap) => {
        const data = docSnap.data();
        const m = (data.mahs || '').trim().toUpperCase();
        if (m) {
          existingMap.set(m, data);
          if (!existingListMap.has(m)) {
            existingListMap.set(m, []);
          }
          existingListMap.get(m).push(data);
        }
      });
    }

    const targetParts = enforceLinkedRules ? parseLinkedClassParts(className) : null;
    const chunkSize = 450;
    let addedCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < studentsList.length; i += chunkSize) {
      const chunk = studentsList.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      let chunkOps = 0;

      chunk.forEach((st) => {
        const cleanMahs = sanitizeText(st.mahs || '', 50).trim().toUpperCase();
        if (!cleanMahs) return;

        if (enforceSingleClass) {
          const existing = existingMap.get(cleanMahs);
          if (existing && existing[idField] !== classId) {
            skippedCount++;
            return;
          }
        }

        if (enforceLinkedRules) {
          const studentGrade = extractGradeNumber(st.khoi || st.tenlop || st.lop || st.className || '');
          if (targetParts?.grade && studentGrade && studentGrade !== targetParts.grade) {
            skippedCount++;
            return;
          }

          const currentEnrollments = existingListMap.get(cleanMahs) || [];
          const hasConflict = currentEnrollments.some((existing) => {
            if (existing[idField] === classId) return false;
            const existingParts = parseLinkedClassParts(existing[nameField] || '');
            if (targetParts?.grade && existingParts.grade && existingParts.grade !== targetParts.grade) {
              return true;
            }
            if (
              targetParts?.classGroupName &&
              existingParts.classGroupName &&
              existingParts.classGroupName.toLowerCase() === targetParts.classGroupName.toLowerCase()
            ) {
              return true;
            }
            return false;
          });

          if (hasConflict) {
            skippedCount++;
            return;
          }
        }

        const safeDocId = `${classId}_${cleanMahs.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        const docRef = doc(db, collectionName, safeDocId);

        const data = {
          [idField]: classId,
          [nameField]: sanitizeText(className, 100),
          mahs: cleanMahs,
          hoten: sanitizeText(st.hoten || '', 100),
          tenlop: sanitizeText(st.tenlop || st.lop || st.className || '', 50),
          studentId: st.studentId || st.id || null,
          createdBy: sanitizeText(createdBy, 100),
          createdAt: serverTimestamp()
        };

        batch.set(docRef, data, { merge: true });
        chunkOps++;
        if (enforceSingleClass) {
          existingMap.set(cleanMahs, data);
        }
        if (enforceLinkedRules) {
          const list = existingListMap.get(cleanMahs) || [];
          if (!list.some((item) => item[idField] === classId)) {
            list.push(data);
            existingListMap.set(cleanMahs, list);
          }
        }
        addedCount++;
      });

      if (chunkOps > 0) {
        await batch.commit();
      }
    }

    return { success: true, count: addedCount, skipped: skippedCount };
  } catch (error) {
    console.error(`Error adding students to ${collectionName}:`, error);
    return { success: false, error: error.message || error.toString() };
  }
};

const removeClassEnrollment = async (collectionName, docId) => {
  try {
    await deleteDoc(doc(db, collectionName, docId));
    return { success: true };
  } catch (error) {
    console.error(`Error removing enrollment from ${collectionName}:`, error);
    return { success: false, error: error.message || error.toString() };
  }
};

const removeMultipleClassEnrollments = async (collectionName, docIds) => {
  try {
    const chunkSize = 450;
    for (let i = 0; i < docIds.length; i += chunkSize) {
      const chunk = docIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach(id => {
        batch.delete(doc(db, collectionName, id));
      });
      await batch.commit();
    }
    return { success: true };
  } catch (error) {
    console.error(`Error batch removing enrollments from ${collectionName}:`, error);
    return { success: false, error: error.message || error.toString() };
  }
};

const transferClassEnrollments = async ({
  collectionName,
  idField,
  nameField,
  fromClassId,
  toClassId,
  toClassName,
  studentsList,
  updatedBy = 'Admin',
  enforceLinkedRules = false
}) => {
  try {
    if (!fromClassId || !toClassId || !studentsList || studentsList.length === 0) {
      return { success: false, error: 'Dữ liệu chuyển lớp không hợp lệ.' };
    }
    if (fromClassId === toClassId) {
      return { success: false, error: 'Lớp chuyển đến phải khác lớp hiện tại.' };
    }

    const existingListMap = new Map();
    const toParts = enforceLinkedRules ? parseLinkedClassParts(toClassName) : null;
    if (enforceLinkedRules) {
      const existingSnap = await getDocs(collection(db, collectionName));
      existingSnap.forEach((docSnap) => {
        const data = docSnap.data();
        const m = (data.mahs || '').trim().toUpperCase();
        if (m) {
          if (!existingListMap.has(m)) {
            existingListMap.set(m, []);
          }
          existingListMap.get(m).push(data);
        }
      });
    }

    const chunkSize = 200;
    let transferredCount = 0;
    let skippedCount = 0;

    for (let i = 0; i < studentsList.length; i += chunkSize) {
      const chunk = studentsList.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      let chunkOps = 0;

      chunk.forEach((st) => {
        const cleanMahs = sanitizeText(st.mahs || '', 50).trim().toUpperCase();
        if (!cleanMahs) return;

        if (enforceLinkedRules) {
          const studentGrade = extractGradeNumber(st.khoi || st.tenlop || st.lop || st.className || '');
          if (toParts?.grade && studentGrade && studentGrade !== toParts.grade) {
            skippedCount++;
            return;
          }

          const currentEnrollments = existingListMap.get(cleanMahs) || [];
          const hasConflict = currentEnrollments.some((existing) => {
            if (existing[idField] === fromClassId) return false;
            if (existing[idField] === toClassId) return true;
            const existingParts = parseLinkedClassParts(existing[nameField] || '');
            if (toParts?.grade && existingParts.grade && existingParts.grade !== toParts.grade) {
              return true;
            }
            if (
              toParts?.classGroupName &&
              existingParts.classGroupName &&
              existingParts.classGroupName.toLowerCase() === toParts.classGroupName.toLowerCase()
            ) {
              return true;
            }
            return false;
          });

          if (hasConflict) {
            skippedCount++;
            return;
          }
        }

        const oldDocId = st.id || `${fromClassId}_${cleanMahs.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        const oldDocRef = doc(db, collectionName, oldDocId);
        batch.delete(oldDocRef);

        const newDocId = `${toClassId}_${cleanMahs.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
        const newDocRef = doc(db, collectionName, newDocId);

        const newData = {
          [idField]: toClassId,
          [nameField]: sanitizeText(toClassName, 100),
          mahs: cleanMahs,
          hoten: sanitizeText(st.hoten || '', 100),
          tenlop: sanitizeText(st.tenlop || st.lop || '', 50),
          studentId: st.studentId || null,
          transferredFrom: sanitizeText(st[nameField] || '', 100),
          transferredAt: serverTimestamp(),
          updatedBy: sanitizeText(updatedBy, 100),
          createdAt: st.createdAt || serverTimestamp()
        };

        batch.set(newDocRef, newData, { merge: true });
        chunkOps++;
        transferredCount++;
      });

      if (chunkOps > 0) {
        await batch.commit();
      }
    }

    if (transferredCount === 0 && skippedCount > 0) {
      return {
        success: false,
        error: 'Không có học sinh hợp lệ để chuyển (lớp liên kết yêu cầu cùng khối và khác tên lớp đã học).'
      };
    }

    return { success: true, count: transferredCount, skipped: skippedCount };
  } catch (error) {
    console.error(`Error transferring enrollments in ${collectionName}:`, error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const fetchAllExtraClassStudents = () =>
  fetchAllClassEnrollments(COLLECTIONS.EXTRA_CLASS_STUDENTS);

export const fetchStudentsForExtraClass = (extraClassId) =>
  fetchClassEnrollmentsByClass(COLLECTIONS.EXTRA_CLASS_STUDENTS, 'extraClassId', extraClassId);

export const addStudentsToExtraClass = (extraClassId, extraClassName, studentsList, createdBy = 'Admin') =>
  addStudentsToClassCollection({
    collectionName: COLLECTIONS.EXTRA_CLASS_STUDENTS,
    idField: 'extraClassId',
    nameField: 'extraClassName',
    classId: extraClassId,
    className: extraClassName,
    studentsList,
    createdBy,
    enforceSingleClass: true
  });

export const removeStudentFromExtraClass = (docId) =>
  removeClassEnrollment(COLLECTIONS.EXTRA_CLASS_STUDENTS, docId);

export const removeMultipleStudentsFromExtraClass = (docIds) =>
  removeMultipleClassEnrollments(COLLECTIONS.EXTRA_CLASS_STUDENTS, docIds);

export const transferExtraClassStudents = (fromClassId, toClassId, toClassName, studentsList, updatedBy = 'Admin') =>
  transferClassEnrollments({
    collectionName: COLLECTIONS.EXTRA_CLASS_STUDENTS,
    idField: 'extraClassId',
    nameField: 'extraClassName',
    fromClassId,
    toClassId,
    toClassName,
    studentsList,
    updatedBy
  });

// --- LINKED CLASS STUDENTS (HỌC SINH LỚP LIÊN KẾT) ---
export const fetchAllLinkedClassStudents = () =>
  fetchAllClassEnrollments(COLLECTIONS.LINKED_CLASS_STUDENTS);

export const fetchStudentsForLinkedClass = (linkedClassId) =>
  fetchClassEnrollmentsByClass(COLLECTIONS.LINKED_CLASS_STUDENTS, 'linkedClassId', linkedClassId);

export const addStudentsToLinkedClass = (linkedClassId, linkedClassName, studentsList, createdBy = 'Admin') =>
  addStudentsToClassCollection({
    collectionName: COLLECTIONS.LINKED_CLASS_STUDENTS,
    idField: 'linkedClassId',
    nameField: 'linkedClassName',
    classId: linkedClassId,
    className: linkedClassName,
    studentsList,
    createdBy,
    enforceSingleClass: false,
    enforceLinkedRules: true
  });

export const removeStudentFromLinkedClass = (docId) =>
  removeClassEnrollment(COLLECTIONS.LINKED_CLASS_STUDENTS, docId);

export const removeMultipleStudentsFromLinkedClass = (docIds) =>
  removeMultipleClassEnrollments(COLLECTIONS.LINKED_CLASS_STUDENTS, docIds);

export const transferLinkedClassStudents = (fromClassId, toClassId, toClassName, studentsList, updatedBy = 'Admin') =>
  transferClassEnrollments({
    collectionName: COLLECTIONS.LINKED_CLASS_STUDENTS,
    idField: 'linkedClassId',
    nameField: 'linkedClassName',
    fromClassId,
    toClassId,
    toClassName,
    studentsList,
    updatedBy,
    enforceLinkedRules: true
  });

// --- STUDENTS ---
export const fetchStudents = async (filters = {}, forceRefresh = false) => {
  try {
    const hasFilters = Object.keys(filters).length > 0;
    
    // Return cache if valid and no specific filters requested
    let minTimestamp = 0;
    if (!hasFilters && !forceRefresh) {
      const metadata = await getSystemCacheMetadata();
      if (metadata && metadata.students_updated_at) {
        minTimestamp = metadata.students_updated_at;
      }
      const cached = getLocalCache('qlhs_cache_students', minTimestamp);
      if (cached) return cached;
    }

    let constraints = [];
    if (filters.grade) constraints.push(where("khoi", "==", filters.grade));
    if (filters.className) constraints.push(where("tenlop", "==", filters.className));

    const q = query(collection(db, COLLECTIONS.STUDENTS), ...constraints);
    const querySnapshot = await getDocs(q);
    const students = [];
    querySnapshot.forEach((doc) => {
      students.push({ id: doc.id, ...doc.data() });
    });
    
    const sorted = students.sort((a, b) => (a.mahs || '').localeCompare(b.mahs || ''));
    
    // Save to cache if no filters
    if (!hasFilters) {
      setLocalCache('qlhs_cache_students', sorted);
    }
    
    return sorted;
  } catch (error) {
    console.error("Error fetching students:", error);
    return [];
  }
};

export const getStudentByCode = async (mahs) => {
  try {
    const q = query(collection(db, COLLECTIONS.STUDENTS), where("mahs", "==", mahs.trim().toUpperCase()));
    const querySnapshot = await getDocs(q);
    if (!querySnapshot.empty) {
      return { success: true, data: { id: querySnapshot.docs[0].id, ...querySnapshot.docs[0].data() } };
    }
    return { success: false };
  } catch (error) {
    console.error("Error finding student:", error);
    return { success: false };
  }
};

export const addStudent = async (studentData) => {
  try {
    const docRef = await addDoc(collection(db, COLLECTIONS.STUDENTS), studentData);
    
    // Đồng bộ ngay vào bộ nhớ đệm cục bộ
    addStudentToLocalCache({ id: docRef.id, ...studentData });
    // Cập nhật timestamp cho toàn hệ thống
    updateSystemCacheMetadata('students_updated_at');

    return { success: true, id: docRef.id };
  } catch (error) {
    return { success: false, error };
  }
};

export const addMultipleStudents = async (studentsArray) => {
  try {
    const batch = writeBatch(db);
    const studentsCol = collection(db, COLLECTIONS.STUDENTS);
    
    studentsArray.forEach((student) => {
      const newDocRef = doc(studentsCol); // auto-generate ID
      batch.set(newDocRef, student);
    });
    
    await batch.commit();

    // Xoá cache cục bộ để tự tải lại danh sách mới nhất
    localStorage.removeItem('qlhs_cache_students');
    // Cập nhật timestamp cho toàn hệ thống
    updateSystemCacheMetadata('students_updated_at');

    return { success: true };
  } catch (error) {
    console.error("Batch add error:", error);
    return { success: false, error };
  }
};

export const deleteStudent = async (studentId) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.STUDENTS, studentId));

    // Đồng bộ ngay vào bộ nhớ đệm cục bộ
    removeStudentFromLocalCache(studentId);
    // Cập nhật timestamp cho toàn hệ thống
    updateSystemCacheMetadata('students_updated_at');

    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

export const isStudentDroppedOut = (student) => {
  if (!student) return false;
  return Boolean(
    student.nghibohoc === true ||
    student.trangthai === 'Nghỉ bỏ học' ||
    student.trangthai === 'Thôi học'
  );
};

const normalizeEmulationText = (val) =>
  String(val || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

const normalizeEmulationClass = (val) =>
  normalizeEmulationText(val).replace(/-/g, '/');

export const buildStudentLookup = (students = []) => {
  const studentById = {};
  const studentByCode = {};
  const droppedOutNameClassSet = new Set();

  (students || []).forEach((s) => {
    if (!s) return;
    if (s.id) studentById[s.id] = s;
    const codeKey = String(s.mahs || '').trim().toUpperCase();
    if (codeKey) studentByCode[codeKey] = s;

    if (isStudentDroppedOut(s)) {
      const nameKey = `${normalizeEmulationText(s.hoten)}|${normalizeEmulationClass(s.tenlop)}`;
      droppedOutNameClassSet.add(nameKey);
    }
  });

  return { studentById, studentByCode, droppedOutNameClassSet };
};

export const getStudentFromLookup = (studentIdOrCode, lookup) => {
  if (!studentIdOrCode || !lookup) return null;
  if (lookup.studentById?.[studentIdOrCode]) {
    return lookup.studentById[studentIdOrCode];
  }
  const codeKey = String(studentIdOrCode).trim().toUpperCase();
  return lookup.studentByCode?.[codeKey] || null;
};

export const isViolationFromDroppedOutStudent = (violation, lookup) => {
  if (!violation || !lookup) return false;
  if (violation.studentId && lookup.studentById?.[violation.studentId]) {
    return isStudentDroppedOut(lookup.studentById[violation.studentId]);
  }
  const codeKey = String(violation.mahs || '').trim().toUpperCase();
  if (codeKey && lookup.studentByCode?.[codeKey]) {
    return isStudentDroppedOut(lookup.studentByCode[codeKey]);
  }
  const nameKey = `${normalizeEmulationText(violation.hoten)}|${normalizeEmulationClass(violation.tenlop)}`;
  return Boolean(lookup.droppedOutNameClassSet?.has(nameKey));
};

const isStudentIdDroppedOut = async (studentId) => {
  if (!studentId) return false;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.STUDENTS, studentId));
    if (snap.exists()) {
      return isStudentDroppedOut(snap.data());
    }
    return false;
  } catch {
    return false;
  }
};

export const updateStudent = async (studentId, updateData) => {
  try {
    const docRef = doc(db, COLLECTIONS.STUDENTS, studentId);
    const firestoreUpdates = { ...updateData };
    if (updateData.pendingDropoutRequest === null) {
      firestoreUpdates.pendingDropoutRequest = deleteField();
    }
    await updateDoc(docRef, firestoreUpdates);

    // Đồng bộ ngay vào bộ nhớ đệm cục bộ
    updateStudentInLocalCache(studentId, updateData);
    // Cập nhật timestamp cho toàn hệ thống
    updateSystemCacheMetadata('students_updated_at');

    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

export const confirmStudentDropout = async (studentId, confirmedBy = 'Admin') => {
  try {
    const updateData = {
      nghibohoc: true,
      trangthai: 'Nghỉ bỏ học',
      dropoutConfirmedBy: sanitizeText(confirmedBy, 100),
      dropoutConfirmedAt: Date.now(),
      pendingDropoutRequest: null
    };
    return await updateStudent(studentId, updateData);
  } catch (error) {
    return { success: false, error };
  }
};

// --- TEACHERS ---
export const fetchTeachers = async () => {
  try {
    const querySnapshot = await getDocs(collection(db, COLLECTIONS.TEACHERS));
    return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  } catch (error) {
    console.error("Lỗi khi tải giáo viên:", error);
    return [];
  }
};

export const addTeacher = async (teacherData) => {
  try {
    const docRef = await addDoc(collection(db, COLLECTIONS.TEACHERS), teacherData);
    return { success: true, id: docRef.id };
  } catch (error) {
    return { success: false, error };
  }
};

export const addMultipleTeachers = async (teachersArray) => {
  try {
    const batch = writeBatch(db);
    const teachersCol = collection(db, COLLECTIONS.TEACHERS);
    
    teachersArray.forEach(teacher => {
      const newDocRef = doc(teachersCol);
      batch.set(newDocRef, teacher);
    });
    
    await batch.commit();
    return { success: true };
  } catch (error) {
    console.error("Batch add error:", error);
    return { success: false, error };
  }
};

export const deleteTeacher = async (teacherId) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.TEACHERS, teacherId));
    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

export const updateTeacher = async (teacherId, updateData) => {
  try {
    const docRef = doc(db, COLLECTIONS.TEACHERS, teacherId);
    await updateDoc(docRef, updateData);
    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

// --- VIOLATIONS ---
export const checkAndSyncLateAttendance = async (studentId, className, date, session, updatedBy = 'Hệ thống') => {
  try {
    if (!studentId || !className || !date || !session) {
      return { updated: false, reason: 'missing_params' };
    }

    const cleanDate = sanitizeDate(date) || date;
    const cleanSession = (session === 'Chiều' || session === 'afternoon') ? 'Chiều' : 'Sáng';
    const safeClassName = sanitizeText(className, 50).replace(/\//g, '-');
    const docId = `${safeClassName}_${cleanDate}_${cleanSession}`;
    const docRef = doc(db, COLLECTIONS.ATTENDANCE, docId);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
      return { updated: false, reason: 'not_attended_yet', session: cleanSession, date: cleanDate };
    }

    const attData = docSnap.data();
    const currentStatus = attData.records ? attData.records[studentId] : null;

    // Kiểm tra nếu học sinh đang bị ghi nhận vắng (không phép, có phép, hoặc chung)
    if (currentStatus === 'absent_kp' || currentStatus === 'absent_p' || currentStatus === 'absent') {
      const updates = {
        [`records.${studentId}`]: 'present',
        [`updatedBy.${studentId}`]: sanitizeText(`${updatedBy} (Đi trễ - tự động đổi sang Có mặt)`, 100),
        updatedAt: serverTimestamp()
      };

      if (attData.reasons && attData.reasons[studentId]) {
        updates[`reasons.${studentId}`] = deleteField();
      }

      await updateDoc(docRef, updates);
      return {
        updated: true,
        previousStatus: currentStatus,
        session: cleanSession,
        date: cleanDate,
        className,
        studentId
      };
    }

    return { updated: false, currentStatus, session: cleanSession, date: cleanDate };
  } catch (error) {
    console.error("Error in checkAndSyncLateAttendance:", error);
    return { updated: false, error: error.message || error.toString() };
  }
};

export const addViolation = async (data) => {
  try {
    // Validate violation payload and image size
    if (data.imageUrl) {
      const imgCheck = validateImageBase64(data.imageUrl);
      if (!imgCheck.isValid) {
        return { success: false, error: imgCheck.error };
      }
    }

    // Chặn ghi nhận vi phạm nếu học sinh đã nghỉ bỏ học
    if (data.studentId) {
      if (await isStudentIdDroppedOut(data.studentId)) {
        return { success: false, error: 'Học sinh đã nghỉ bỏ học, không thể ghi nhận vi phạm.' };
      }
    } else if (data.mahs) {
      const stRes = await getStudentByCode(data.mahs);
      if (stRes.success && isStudentDroppedOut(stRes.data)) {
        return { success: false, error: 'Học sinh đã nghỉ bỏ học, không thể ghi nhận vi phạm.' };
      }
    }

    const cleanData = {
      ...data,
      hoten: sanitizeText(data.hoten || data.studentName, 100),
      tenlop: sanitizeText(data.tenlop || data.className, 50),
      noidung: sanitizeText(data.noidung || data.violationType || data.description, 500),
      mota: sanitizeText(data.mota || data.description, 500),
      nguoinhap: sanitizeText(data.nguoinhap || data.reporter, 100),
      diemtru: typeof data.diemtru === 'number' ? Math.max(0, data.diemtru) : (Number(data.diemtru) || 0),
      createdAt: Timestamp.now()
    };

    const docRef = await addDoc(collection(db, COLLECTIONS.VIOLATIONS), cleanData);

    // Tự động kiểm tra và đồng bộ chuyên cần nếu là lỗi "Đi trễ"
    let attendanceSync = { updated: false };
    const violationType = (cleanData.loaivipham || '').trim();
    if (violationType === 'Đi trễ' || violationType.toLowerCase() === 'đi trễ') {
      try {
        let studentId = cleanData.studentId;
        if (!studentId && cleanData.mahs) {
          const stRes = await getStudentByCode(cleanData.mahs);
          if (stRes.success && stRes.data) {
            studentId = stRes.data.id;
          }
        }

        const currentHour = new Date().getHours();
        const currentSession = currentHour < 12 ? 'Sáng' : 'Chiều';
        const violationDate = cleanData.ngayvipham || new Date().toISOString().split('T')[0];

        attendanceSync = await checkAndSyncLateAttendance(
          studentId,
          cleanData.tenlop,
          violationDate,
          currentSession,
          cleanData.createdBy || cleanData.nguoinhap || 'Hệ thống'
        );
      } catch (attErr) {
        console.error("Lỗi khi tự động đồng bộ chuyên cần do đi trễ:", attErr);
      }
    }

    return { success: true, id: docRef.id, attendanceSync };
  } catch (error) {
    console.error("Error adding violation: ", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const getRecentViolations = async (days = 30) => {
  try {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);
    
    const q = query(
      collection(db, COLLECTIONS.VIOLATIONS), 
      where('createdAt', '>=', Timestamp.fromDate(fromDate)),
      orderBy('createdAt', 'desc')
    );
    const querySnapshot = await getDocs(q);
    const data = [];
    querySnapshot.forEach((doc) => {
      data.push({ id: doc.id, ...doc.data() });
    });
    return data;
  } catch (e) {
    console.error("Error fetching violations: ", e);
    return [];
  }
};

export const fetchViolationsByTimeRange = async (startDate, endDate) => {
  const sortDesc = (list) =>
    list.sort((a, b) => {
      const dateCmp = String(b.ngayvipham || '').localeCompare(String(a.ngayvipham || ''));
      if (dateCmp !== 0) return dateCmp;
      const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
      const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
      return bTime - aTime;
    });

  if (!startDate || !endDate) {
    try {
      const q = query(collection(db, COLLECTIONS.VIOLATIONS), orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);
      return sortDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (e) {
      console.warn("Fallback fetching all violations:", e);
      try {
        const snap = await getDocs(collection(db, COLLECTIONS.VIOLATIONS));
        return sortDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err2) {
        console.error("Error fetching all violations:", err2);
        return [];
      }
    }
  }

  try {
    const q = query(
      collection(db, COLLECTIONS.VIOLATIONS),
      where('ngayvipham', '>=', startDate),
      where('ngayvipham', '<=', endDate),
      orderBy('ngayvipham', 'desc')
    );
    const snap = await getDocs(q);
    return sortDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  } catch (e) {
    console.warn("Fallback fetching violations by range:", e);
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.VIOLATIONS));
      const filtered = [];
      snap.forEach((d) => {
        const data = d.data();
        if (data.ngayvipham && data.ngayvipham >= startDate && data.ngayvipham <= endDate) {
          filtered.push({ id: d.id, ...data });
        }
      });
      return sortDesc(filtered);
    } catch (err2) {
      console.error("Error in fallback fetchViolationsByTimeRange:", err2);
      return [];
    }
  }
};

export const searchViolations = async (searchTerm) => {
  try {
    const q = query(collection(db, COLLECTIONS.VIOLATIONS), orderBy('createdAt', 'desc'));
    const querySnapshot = await getDocs(q);
    const data = [];
    const term = sanitizeText(searchTerm, 100).toLowerCase();
    
    querySnapshot.forEach((doc) => {
      const d = doc.data();
      const hoten = (d.hoten || '').toLowerCase();
      const tenlop = (d.tenlop || '').toLowerCase();
      const mahs = (d.mahs || '').toLowerCase();

      if(hoten.includes(term) || tenlop.includes(term) || mahs.includes(term)) {
        data.push({ id: doc.id, ...d });
      }
    });
    return data;
  } catch (e) {
    console.error("Error searching violations: ", e);
    return [];
  }
};

export const deleteViolation = async (violationId) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.VIOLATIONS, violationId));
    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

export const updateViolationStatus = async (violationId, newStatus) => {
  try {
    await updateDoc(doc(db, COLLECTIONS.VIOLATIONS, violationId), {
      trangthai: sanitizeText(newStatus, 50)
    });
    return { success: true };
  } catch (error) {
    return { success: false, error };
  }
};

export const updateViolationDetails = async (violationId, updates) => {
  try {
    if (updates.imageUrl) {
      const imgCheck = validateImageBase64(updates.imageUrl);
      if (!imgCheck.isValid) {
        return { success: false, error: imgCheck.error };
      }
    }

    const cleanUpdates = { ...updates };
    if (cleanUpdates.hoten !== undefined) cleanUpdates.hoten = sanitizeText(cleanUpdates.hoten, 100);
    if (cleanUpdates.tenlop !== undefined) cleanUpdates.tenlop = sanitizeText(cleanUpdates.tenlop, 50);
    if (cleanUpdates.noidung !== undefined) cleanUpdates.noidung = sanitizeText(cleanUpdates.noidung, 500);
    if (cleanUpdates.mota !== undefined) cleanUpdates.mota = sanitizeText(cleanUpdates.mota, 500);
    if (cleanUpdates.nguoinhap !== undefined) cleanUpdates.nguoinhap = sanitizeText(cleanUpdates.nguoinhap, 100);

    const violationRef = doc(db, COLLECTIONS.VIOLATIONS, violationId);
    await updateDoc(violationRef, {
      ...cleanUpdates,
      updatedAt: serverTimestamp()
    });
    return { success: true };
  } catch (error) {
    console.error("Error updating violation details: ", error);
    return { success: false, error: error.message || error.toString() };
  }
};

// --- ATTENDANCE ---
export const saveAttendance = async (date, session, className, attendanceData, createdBy = 'Hệ thống', reasonsData = {}) => {
  try {
    const cleanDate = sanitizeDate(date) || date;
    const cleanSession = (session === 'Chiều' || session === 'afternoon') ? 'Chiều' : 'Sáng';
    const cleanClassName = sanitizeText(className, 50);
    const safeClassName = cleanClassName.replace(/\//g, '-');
    const docId = `${safeClassName}_${cleanDate}_${cleanSession}`;
    const docRef = doc(db, COLLECTIONS.ATTENDANCE, docId);
    
    // Sanitize reasons
    const cleanReasons = {};
    if (reasonsData && typeof reasonsData === 'object') {
      for (const stId in reasonsData) {
        cleanReasons[stId] = sanitizeText(reasonsData[stId], 255);
      }
    }

    const docData = {
      date: cleanDate,
      session: cleanSession,
      className: cleanClassName,
      records: attendanceData, // Object mapping studentId -> status
      createdBy: sanitizeText(createdBy, 100),
      updatedAt: serverTimestamp()
    };
    
    if (Object.keys(cleanReasons).length > 0) {
      docData.reasons = cleanReasons;
    }

    await setDoc(docRef, docData, { merge: true });
    return { success: true };
  } catch (error) {
    console.error("Error saving attendance:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

const getAttendanceDocRef = (date, session, className) => {
  const cleanDate = sanitizeDate(date) || date;
  const cleanSession = (session === 'Chiều' || session === 'afternoon') ? 'Chiều' : 'Sáng';
  const safeClassName = sanitizeText(className, 50).replace(/\//g, '-');
  const docId = `${safeClassName}_${cleanDate}_${cleanSession}`;
  return doc(db, COLLECTIONS.ATTENDANCE, docId);
};

export const updateAttendanceStudent = async (date, session, className, studentId, newStatus, proofBase64, updatedBy = null, reason = null) => {
  try {
    if (await isStudentIdDroppedOut(studentId)) {
      return { success: false, error: 'Học sinh đã nghỉ bỏ học, không thể cập nhật chuyên cần.' };
    }
    if (proofBase64) {
      const imgCheck = validateImageBase64(proofBase64);
      if (!imgCheck.isValid) {
        return { success: false, error: imgCheck.error };
      }
    }

    const docRef = getAttendanceDocRef(date, session, className);
    
    const updates = {
      [`records.${studentId}`]: sanitizeText(newStatus, 50),
      [`pendingRequests.${studentId}`]: deleteField(),
      updatedAt: serverTimestamp()
    };
    if (newStatus === 'absent_kp') {
      updates[`reasons.${studentId}`] = deleteField();
      updates[`proofs.${studentId}`] = deleteField();
    } else {
      if (proofBase64) {
        updates[`proofs.${studentId}`] = proofBase64;
      }
      if (reason) {
        updates[`reasons.${studentId}`] = sanitizeText(reason, 255);
      }
    }
    if (updatedBy) {
      updates[`updatedBy.${studentId}`] = sanitizeText(updatedBy, 100);
    }
    
    await updateDoc(docRef, updates);
    return { success: true };
  } catch (error) {
    console.error("Error updating attendance student:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const submitAttendancePendingRequest = async ({
  date,
  session,
  className,
  studentId,
  requestType,
  currentStatus,
  currentReason = null,
  requestedStatus = 'absent_p',
  requestedReason,
  proofImage,
  requestedBy,
  requestedById = '',
  requestedByRole = ''
}) => {
  try {
    if (await isStudentIdDroppedOut(studentId)) {
      return { success: false, error: 'Học sinh đã nghỉ bỏ học, không thể gửi duyệt phép.' };
    }
    if (!proofImage) {
      return { success: false, error: 'Bắt buộc phải có ảnh minh chứng.' };
    }
    const imgCheck = validateImageBase64(proofImage);
    if (!imgCheck.isValid) {
      return { success: false, error: imgCheck.error };
    }

    const docRef = getAttendanceDocRef(date, session, className);
    const pendingPayload = {
      status: 'pending',
      requestType: sanitizeText(requestType, 50),
      currentStatus: sanitizeText(currentStatus, 50),
      currentReason: currentReason ? sanitizeText(currentReason, 255) : null,
      requestedStatus: sanitizeText(requestedStatus, 50),
      requestedReason: sanitizeText(requestedReason || 'Việc riêng', 255),
      proofImage,
      requestedBy: sanitizeText(requestedBy || 'Giáo viên', 100),
      requestedById: sanitizeText(requestedById, 100),
      requestedByRole: sanitizeText(requestedByRole, 50),
      requestedAt: Date.now()
    };

    await updateDoc(docRef, {
      [`pendingRequests.${studentId}`]: pendingPayload,
      updatedAt: serverTimestamp()
    });
    return { success: true, pendingRequest: pendingPayload };
  } catch (error) {
    console.error("Error submitting attendance pending request:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const approveAttendancePendingRequest = async ({
  date,
  session,
  className,
  studentId,
  approvedStatus = 'absent_p',
  approvedReason = 'Việc riêng',
  proofImage = null,
  approvedBy = 'Admin'
}) => {
  try {
    if (await isStudentIdDroppedOut(studentId)) {
      return { success: false, error: 'Học sinh đã nghỉ bỏ học, không thể duyệt phép.' };
    }
    if (proofImage) {
      const imgCheck = validateImageBase64(proofImage);
      if (!imgCheck.isValid) {
        return { success: false, error: imgCheck.error };
      }
    }

    const docRef = getAttendanceDocRef(date, session, className);
    const updates = {
      [`records.${studentId}`]: sanitizeText(approvedStatus, 50),
      [`reasons.${studentId}`]: sanitizeText(approvedReason, 255),
      [`updatedBy.${studentId}`]: sanitizeText(approvedBy, 100),
      [`pendingRequests.${studentId}`]: deleteField(),
      updatedAt: serverTimestamp()
    };
    if (proofImage) {
      updates[`proofs.${studentId}`] = proofImage;
    }

    await updateDoc(docRef, updates);
    return { success: true };
  } catch (error) {
    console.error("Error approving attendance pending request:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const rejectAttendancePendingRequest = async ({
  date,
  session,
  className,
  studentId,
  rejectedBy = 'Admin',
  rejectReason = 'Minh chứng chưa phù hợp'
}) => {
  try {
    const docRef = getAttendanceDocRef(date, session, className);
    await updateDoc(docRef, {
      [`pendingRequests.${studentId}.status`]: 'rejected',
      [`pendingRequests.${studentId}.reviewedBy`]: sanitizeText(rejectedBy, 100),
      [`pendingRequests.${studentId}.reviewedAt`]: Date.now(),
      [`pendingRequests.${studentId}.rejectReason`]: sanitizeText(rejectReason || 'Minh chứng chưa phù hợp', 255),
      updatedAt: serverTimestamp()
    });
    return { success: true };
  } catch (error) {
    console.error("Error rejecting attendance pending request:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const getAttendanceForDateClass = async (date, session, className) => {
  try {
    const docRef = getAttendanceDocRef(date, session, className);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data();
    }
    return null;
  } catch (e) {
    console.error("Error fetching attendance for date/class:", e);
    return null;
  }
};

export const saveExtraClassAttendance = async (date, extraClassId, extraClassName, attendanceData, createdBy = 'Hệ thống') => {
  try {
    const cleanDate = sanitizeDate(date) || date;
    const cleanExtraClassId = sanitizeText(extraClassId, 100);
    const cleanExtraClassName = sanitizeText(extraClassName, 100);
    const docId = `${cleanExtraClassId}_${cleanDate}`;
    const docRef = doc(db, COLLECTIONS.EXTRA_CLASS_ATTENDANCE, docId);

    const docData = {
      date: cleanDate,
      extraClassId: cleanExtraClassId,
      extraClassName: cleanExtraClassName,
      records: attendanceData, // studentId -> 'present' | 'absent'
      createdBy: sanitizeText(createdBy, 100),
      updatedAt: serverTimestamp()
    };

    await setDoc(docRef, docData, { merge: true });
    return { success: true };
  } catch (error) {
    console.error("Error saving extra class attendance:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const getExtraClassAttendance = async (date, extraClassId) => {
  try {
    if (!date || !extraClassId) return null;
    const docId = `${extraClassId}_${date}`;
    const docRef = doc(db, COLLECTIONS.EXTRA_CLASS_ATTENDANCE, docId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return docSnap.data();
    }
    return null;
  } catch (error) {
    console.error("Error getting extra class attendance:", error);
    return null;
  }
};

export const getExtraClassAttendanceHistory = async (days = 60) => {
  try {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);
    const dateStr = fromDate.toISOString().split('T')[0];

    try {
      const q = query(
        collection(db, COLLECTIONS.EXTRA_CLASS_ATTENDANCE),
        where('date', '>=', dateStr),
        orderBy('date', 'desc')
      );
      const querySnapshot = await getDocs(q);
      const data = [];
      querySnapshot.forEach((doc) => {
        data.push({ id: doc.id, ...doc.data() });
      });
      return data;
    } catch (indexError) {
      const snap = await getDocs(collection(db, COLLECTIONS.EXTRA_CLASS_ATTENDANCE));
      const data = [];
      snap.forEach((doc) => {
        const d = doc.data();
        if (!dateStr || (d.date && d.date >= dateStr)) {
          data.push({ id: doc.id, ...d });
        }
      });
      return data.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    }
  } catch (error) {
    console.error("Error fetching extra class attendance history:", error);
    return [];
  }
};

export const getAttendanceByDate = async (date) => {
  try {
    const q = query(collection(db, COLLECTIONS.ATTENDANCE), where('date', '==', date));
    const querySnapshot = await getDocs(q);
    const data = [];
    querySnapshot.forEach((doc) => {
      data.push({ id: doc.id, ...doc.data() });
    });
    return data;
  } catch (e) {
    console.error("Error fetching attendance for date:", e);
    return [];
  }
};

export const getAttendanceHistory = async (days = 30) => {
  try {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);
    const dateStr = fromDate.toISOString().split('T')[0];

    const q = query(
      collection(db, COLLECTIONS.ATTENDANCE),
      where('date', '>=', dateStr),
      orderBy('date', 'desc')
    );
    const querySnapshot = await getDocs(q);
    const data = [];
    querySnapshot.forEach((doc) => {
      data.push({ id: doc.id, ...doc.data() });
    });
    return data;
  } catch (e) {
    console.error("Error fetching attendance:", e);
    return [];
  }
};

export const fetchAttendanceByTimeRange = async (startDate, endDate) => {
  const sortDesc = (list) =>
    list.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  if (startDate && endDate) {
    const data = await fetchAttendanceByDateRange(startDate, endDate);
    return sortDesc(data);
  }

  try {
    const q = query(collection(db, COLLECTIONS.ATTENDANCE), orderBy('date', 'desc'));
    const snap = await getDocs(q);
    return sortDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  } catch (e) {
    console.warn("Fallback fetching all attendance:", e);
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.ATTENDANCE));
      return sortDesc(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err2) {
      console.error("Error fetching all attendance:", err2);
      return [];
    }
  }
};

export const fetchAttendanceByDateRange = async (startDate, endDate) => {
  try {
    const q = query(
      collection(db, COLLECTIONS.ATTENDANCE),
      where('date', '>=', startDate),
      where('date', '<=', endDate)
    );
    const querySnapshot = await getDocs(q);
    const data = [];
    querySnapshot.forEach((doc) => {
      data.push({ id: doc.id, ...doc.data() });
    });
    return data;
  } catch (e) {
    console.error("Error fetching attendance by date range, falling back to client filter:", e);
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.ATTENDANCE));
      const fallbackData = [];
      snap.forEach((doc) => {
        const d = doc.data();
        if (d.date && d.date >= startDate && d.date <= endDate) {
          fallbackData.push({ id: doc.id, ...d });
        }
      });
      return fallbackData;
    } catch (err2) {
      console.error("Error in fallback fetch attendance:", err2);
      return [];
    }
  }
};

// --- CLASS SANITATION (CHẤM VỆ SINH LỚP) ---
export const saveClassSanitation = async (date, session, records, user) => {
  try {
    const cleanDate = sanitizeDate(date) || date;
    const cleanSession = (session === 'Chiều' || session === 'afternoon') ? 'Chiều' : 'Sáng';
    const batch = writeBatch(db);
    
    const classList = Array.isArray(records) ? records : Object.values(records);
    
    classList.forEach((rec) => {
      if (!rec.className) return;
      const cleanClassName = sanitizeText(rec.className, 50);
      const safeClassName = cleanClassName.replace(/\//g, '-');
      const docId = `${safeClassName}_${cleanDate}_${cleanSession}`;
      const docRef = doc(db, COLLECTIONS.CLASS_SANITATION, docId);
      
      const payload = {
        className: cleanClassName,
        date: cleanDate,
        session: cleanSession,
        score: typeof rec.score === 'number' ? rec.score : 20,
        rating: rec.rating || (rec.score >= 18 ? 'Tốt' : rec.score >= 14 ? 'Khá' : rec.score >= 10 ? 'Trung bình' : 'Chưa đạt'),
        violations: Array.isArray(rec.violations) ? rec.violations : [],
        note: sanitizeText(rec.note || '', 500),
        gradedBy: user?.fullName || user?.username || 'Giám thị',
        gradedById: user?.id || null,
        updatedAt: serverTimestamp()
      };
      batch.set(docRef, payload, { merge: true });
    });
    
    await batch.commit();
    return { success: true };
  } catch (error) {
    console.error("Error saving class sanitation:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const fetchClassSanitationByDate = async (date, session) => {
  try {
    const cleanDate = sanitizeDate(date) || date;
    const cleanSession = (session === 'Chiều' || session === 'afternoon') ? 'Chiều' : 'Sáng';
    const q = query(
      collection(db, COLLECTIONS.CLASS_SANITATION),
      where('date', '==', cleanDate),
      where('session', '==', cleanSession)
    );
    const snap = await getDocs(q);
    const result = {};
    snap.forEach((doc) => {
      const data = doc.data();
      result[data.className] = { id: doc.id, ...data };
    });
    return result;
  } catch (error) {
    console.error("Error fetching class sanitation:", error);
    return {};
  }
};

export const fetchClassSanitationHistory = async (days = 30) => {
  try {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - days);
    const dateStr = fromDate.toISOString().split('T')[0];

    const q = query(
      collection(db, COLLECTIONS.CLASS_SANITATION),
      where('date', '>=', dateStr),
      orderBy('date', 'desc')
    );
    const snap = await getDocs(q);
    const result = [];
    snap.forEach((doc) => {
      result.push({ id: doc.id, ...doc.data() });
    });
    return result;
  } catch (error) {
    console.error("Error fetching sanitation history:", error);
    return [];
  }
};

export const deleteClassSanitation = async (docId) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.CLASS_SANITATION, docId));
    return { success: true };
  } catch (error) {
    console.error("Error deleting class sanitation:", error);
    return { success: false, error };
  }
};

export const addClassSanitationDeduction = async (data) => {
  try {
    const cleanData = {
      week: String(data.week || '1'),
      className: sanitizeText(data.className || '', 50),
      pointsDeducted: Math.max(0, parseFloat(data.pointsDeducted) || 0),
      violations: Array.isArray(data.violations) ? data.violations : [],
      note: sanitizeText(data.note || '', 500),
      gradedBy: sanitizeText(data.gradedBy || 'Giám thị', 100),
      gradedById: data.gradedById || null,
      date: data.date || format(new Date(), 'yyyy-MM-dd'),
      createdAt: serverTimestamp()
    };
    const docRef = await addDoc(collection(db, COLLECTIONS.CLASS_SANITATION), cleanData);
    return { success: true, id: docRef.id };
  } catch (error) {
    console.error("Error adding class sanitation deduction:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const deleteClassSanitationDeduction = async (id) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.CLASS_SANITATION, id));
    return { success: true };
  } catch (error) {
    console.error("Error deleting sanitation deduction:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const fetchClassSanitationByWeek = async (week) => {
  try {
    const weekStr = String(week);
    const q = query(
      collection(db, COLLECTIONS.CLASS_SANITATION),
      where('week', '==', weekStr)
    );
    const snap = await getDocs(q);
    const deductions = [];
    snap.forEach((d) => {
      deductions.push({ id: d.id, ...d.data() });
    });
    return deductions;
  } catch (error) {
    console.error("Error fetching class sanitation by week:", error);
    return [];
  }
};

// --- WEEKLY EMULATION (TÍNH THI ĐUA TUẦN) ---
export const getAbsentPPenalty = (rawReason) => {
  const reasonLower = String(rawReason || 'Việc riêng').trim().toLowerCase();
  if (reasonLower.includes('gxn')) return 0; // Bệnh có GXN: 0đ
  if (reasonLower.includes('nhà có tang') || reasonLower.includes('tang')) return 0; // Nhà có tang: 0đ
  if (reasonLower.includes('bệnh') || reasonLower.includes('benh')) return 0.5; // Bệnh thông thường (hoặc bệnh không GXN): -0.5đ
  return 1; // Việc riêng (hoặc lý do khác): -1đ
};

export const saveWeeklyEmulation = async (week, data, user) => {
  try {
    const weekStr = String(week);
    const docRef = doc(db, COLLECTIONS.WEEKLY_EMULATION, `week_${weekStr}`);
    await setDoc(docRef, {
      week: weekStr,
      data,
      updatedAt: serverTimestamp(),
      updatedBy: user?.fullName || user?.username || 'Hệ thống'
    }, { merge: true });
    return { success: true };
  } catch (error) {
    console.error("Error saving weekly emulation:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const fetchWeeklyEmulation = async (week) => {
  try {
    const weekStr = String(week);
    const docRef = doc(db, COLLECTIONS.WEEKLY_EMULATION, `week_${weekStr}`);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data();
    }
    return null;
  } catch (error) {
    console.error("Error fetching weekly emulation:", error);
    return null;
  }
};

export const deleteWeeklyEmulation = async (week) => {
  try {
    const weekStr = String(week);
    const docRef = doc(db, COLLECTIONS.WEEKLY_EMULATION, `week_${weekStr}`);
    await deleteDoc(docRef);
    return { success: true };
  } catch (error) {
    console.error("Error deleting weekly emulation:", error);
    return { success: false, error: error.message || error.toString() };
  }
};

export const fetchAllWeeklyEmulations = async () => {
  try {
    const snap = await getDocs(collection(db, COLLECTIONS.WEEKLY_EMULATION));
    const list = [];
    snap.forEach((d) => {
      const data = d.data() || {};
      const weekNum = parseInt(String(data.week || d.id.replace(/^week_/, '')), 10);
      if (!isNaN(weekNum)) {
        list.push({ id: d.id, weekNum, ...data });
      }
    });
    return list.sort((a, b) => a.weekNum - b.weekNum);
  } catch (error) {
    console.error("Error fetching all weekly emulations:", error);
    return [];
  }
};

export const fetchAllViolations = async () => {
  try {
    const q = query(collection(db, COLLECTIONS.VIOLATIONS), orderBy('createdAt', 'desc'));
    const querySnapshot = await getDocs(q);
    const data = [];
    querySnapshot.forEach((doc) => {
      data.push({ id: doc.id, ...doc.data() });
    });
    return data;
  } catch (e) {
    console.error("Error fetching all violations:", e);
    // Fallback if index issues
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.VIOLATIONS));
      const data = [];
      snap.forEach((doc) => {
        data.push({ id: doc.id, ...doc.data() });
      });
      return data;
    } catch (err2) {
      console.error("Error in fallback fetchAllViolations:", err2);
      return [];
    }
  }
};

// --- VIOLATION TYPES ---
export const fetchViolationTypes = async (forceRefresh = false) => {
  try {
    if (!forceRefresh) {
      const cached = getLocalCache('qlhs_cache_violationTypes');
      if (cached) return cached;
    }

    const defaultTypes = [
      'Đi trễ',
      'Sai đồng phục',
      'Vi phạm nội quy lớp học',
      'Vô lễ với giáo viên',
      'Đánh nhau',
      'Mang/Sử dụng điện thoại',
      'Mang giày sai quy định',
      'Phá hoại tài sản nhà trường'
    ];
    
    const q = collection(db, 'custom_violations');
    const querySnapshot = await getDocs(q);
    const customTypes = [];
    querySnapshot.forEach((doc) => {
      customTypes.push(doc.data().name);
    });
    
    const merged = Array.from(new Set([...defaultTypes, ...customTypes]));
    const data = [...merged.map(t => ({ value: t, label: t })), { value: 'Khác', label: 'Khác' }];
    setLocalCache('qlhs_cache_violationTypes', data);
    return data;
  } catch (error) {
    console.error("Error fetching violation types:", error);
    return [];
  }
};

export const addCustomViolationType = async (typeName) => {
  if (!typeName || !typeName.trim()) return { success: false };
  try {
    const q = query(collection(db, 'custom_violations'), where("name", "==", typeName.trim()));
    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) {
      await addDoc(collection(db, 'custom_violations'), {
        name: typeName.trim(),
        createdAt: Timestamp.now()
      });
    }
    return { success: true };
  } catch (error) {
    console.error("Error adding custom violation type:", error);
    return { success: false, error };
  }
};

// --- SETTINGS ---
export const fetchSystemSettings = async (forceRefresh = false) => {
  try {
    if (!forceRefresh && AppCache.settings.data && (Date.now() - AppCache.settings.timestamp < CACHE_TTL)) {
      return AppCache.settings.data;
    }
    
    // Return default settings directly. Real DB logic can be added later.
    // For now we try to read from "settings" collection "academic_year" doc
    const q = collection(db, 'settings');
    const querySnapshot = await getDocs(q);
    let settings = {
      semester1StartDate: '2026-09-07',
      semester2StartDate: '2027-01-18',
      semester1Weeks: 18,
      semester2Weeks: 17
    };
    querySnapshot.forEach((doc) => {
      if (doc.id === 'academic_year') {
        const data = doc.data();
        // Migrate old schoolYearStartDate to semester1StartDate if needed
        if (data.schoolYearStartDate && !data.semester1StartDate) {
          data.semester1StartDate = data.schoolYearStartDate;
        }
        settings = { ...settings, ...data };
      }
    });
    
    AppCache.settings.data = settings;
    AppCache.settings.timestamp = Date.now();
    return settings;
  } catch (error) {
    console.error("Error fetching settings:", error);
    return {
      semester1StartDate: '2026-09-07',
      semester2StartDate: '2027-01-18',
      semester1Weeks: 18,
      semester2Weeks: 17
    };
  }
};

export const updateSystemSettings = async (settingsData) => {
  try {
    const docRef = doc(db, 'settings', 'academic_year');
    await setDoc(docRef, settingsData, { merge: true });
    return { success: true };
  } catch (error) {
    console.error("Error updating settings:", error);
    return { success: false, error };
  }
};

const DEFAULT_SYSTEM_CONFIG = {
  latestVersion: '1.0.0',
  downloadLink: '',
  maintenanceMode: false,
  activeTheme: 'default',
  otaEnabled: false,
  otaVersion: '',
  otaBuildId: '',
  otaBundleUrl: '',
  otaChecksum: '',
  otaNotes: '',
  otaRequestedAt: 0,
  otaRequestedBy: '',
  minNativeVersion: ''
};

export const getSystemConfig = async () => {
  try {
    const docRef = doc(db, 'settings', 'system_config');
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { ...DEFAULT_SYSTEM_CONFIG, ...docSnap.data() };
    }
    return { ...DEFAULT_SYSTEM_CONFIG };
  } catch (error) {
    console.error("Error getting system config:", error);
    return { ...DEFAULT_SYSTEM_CONFIG };
  }
};

export const updateSystemConfig = async (configData) => {
  try {
    const docRef = doc(db, 'settings', 'system_config');
    await setDoc(docRef, configData, { merge: true });
    return { success: true };
  } catch (error) {
    console.error("Error updating system config:", error);
    return { success: false, error };
  }
};

// --- QUẢN LÝ THÔNG BÁO HỆ THỐNG (MESSAGE BOX) ---

export const isAnnouncementTargetedToUser = (announcement, user) => {
  if (!announcement || !user?.id) return false;
  const rawRoles = Array.isArray(user.role)
    ? user.role
    : (user.role ? [user.role] : []);
  const userRoles = rawRoles.map((r) => String(r).toLowerCase().trim());

  if (announcement.targetType === 'all') {
    return true;
  }

  if (announcement.targetType === 'roles') {
    const targetRoles = Array.isArray(announcement.targetRoles) ? announcement.targetRoles : [];
    return targetRoles.some((targetRole) => {
      const normalized = String(targetRole).toLowerCase().trim();
      if (normalized === 'admin') {
        return userRoles.includes('admin') || userRoles.includes('vip-admin');
      }
      return userRoles.includes(normalized);
    });
  }

  if (announcement.targetType === 'users') {
    const targetUserIds = Array.isArray(announcement.targetUserIds) ? announcement.targetUserIds : [];
    return targetUserIds.some((id) => String(id) === String(user.id));
  }

  return false;
};

export const createAnnouncement = async ({
  title,
  content,
  targetType = 'all',
  targetRoles = [],
  targetUserIds = [],
  senderId = '',
  senderName = 'Quản trị viên'
}) => {
  try {
    const cleanTitle = sanitizeText(title || '').trim();
    const cleanContent = String(content || '')
      .replace(/[<>]/g, '')
      .trim();

    if (!cleanTitle || !cleanContent) {
      return { success: false, error: 'Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo.' };
    }

    const payload = {
      title: cleanTitle,
      content: cleanContent,
      targetType,
      targetRoles: targetType === 'roles' ? targetRoles : [],
      targetUserIds: targetType === 'users' ? targetUserIds : [],
      senderId,
      senderName: sanitizeText(senderName || 'Quản trị viên'),
      seenBy: [],
      createdAt: Date.now()
    };

    const docRef = await addDoc(collection(db, COLLECTIONS.ANNOUNCEMENTS), payload);
    const createdItem = { id: docRef.id, ...payload };
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('qlhs-announcement-created', { detail: createdItem }));
    }
    return { success: true, id: docRef.id, data: createdItem };
  } catch (error) {
    console.error("Error creating announcement:", error);
    return { success: false, error: error?.message || 'Không thể gửi thông báo.' };
  }
};

export const listenToAnnouncements = (callback) => {
  const colRef = collection(db, COLLECTIONS.ANNOUNCEMENTS);
  return onSnapshot(colRef, (snap) => {
    const list = [];
    snap.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    callback(list.slice(0, 50));
  }, (error) => {
    console.error("Error listening to announcements:", error);
  });
};

export const fetchAnnouncementsOnce = async () => {
  try {
    const snap = await getDocs(collection(db, COLLECTIONS.ANNOUNCEMENTS));
    const list = [];
    snap.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...docSnap.data() });
    });
    list.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    return list.slice(0, 50);
  } catch (error) {
    console.error("Error fetching announcements:", error);
    return [];
  }
};

export const markAnnouncementAsSeen = async (announcementId, userId) => {
  if (!announcementId || !userId) return { success: false };
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(`qlhs_seen_ann_${announcementId}_${userId}`, '1');
    }
    const docRef = doc(db, COLLECTIONS.ANNOUNCEMENTS, announcementId);
    await updateDoc(docRef, {
      seenBy: arrayUnion(userId)
    });
    return { success: true };
  } catch (error) {
    console.error("Error marking announcement as seen:", error);
    return { success: false, error };
  }
};

export const deleteAnnouncement = async (announcementId) => {
  try {
    await deleteDoc(doc(db, COLLECTIONS.ANNOUNCEMENTS, announcementId));
    return { success: true };
  } catch (error) {
    console.error("Error deleting announcement:", error);
    return { success: false, error };
  }
};

// --- SAO LƯU & KHÔI PHỤC DỮ LIỆU ---

export const exportDatabase = async () => {
  try {
    const data = {
      students: [],
      classes: [],
      violations: [],
      attendance: [],
      settings: [],
      notifications: [],
      daily_logs: [],
      class_sanitation: []
    };
    
    // Fetch all collections except users
    const studentsSnap = await getDocs(collection(db, COLLECTIONS.STUDENTS));
    studentsSnap.forEach(doc => data.students.push({ id: doc.id, ...doc.data() }));
    
    const classesSnap = await getDocs(collection(db, COLLECTIONS.CLASSES));
    classesSnap.forEach(doc => data.classes.push({ id: doc.id, ...doc.data() }));
    
    const violationsSnap = await getDocs(collection(db, COLLECTIONS.VIOLATIONS));
    violationsSnap.forEach(doc => data.violations.push({ id: doc.id, ...doc.data() }));
    
    const attendanceSnap = await getDocs(collection(db, COLLECTIONS.ATTENDANCE));
    attendanceSnap.forEach(doc => data.attendance.push({ id: doc.id, ...doc.data() }));

    const settingsSnap = await getDocs(collection(db, 'settings'));
    settingsSnap.forEach(doc => data.settings.push({ id: doc.id, ...doc.data() }));

    const notifSnap = await getDocs(collection(db, COLLECTIONS.NOTIFICATIONS));
    notifSnap.forEach(doc => data.notifications.push({ id: doc.id, ...doc.data() }));

    const dailyLogsSnap = await getDocs(collection(db, COLLECTIONS.DAILY_LOGS));
    dailyLogsSnap.forEach(doc => data.daily_logs.push({ id: doc.id, ...doc.data() }));

    const sanitationSnap = await getDocs(collection(db, COLLECTIONS.CLASS_SANITATION));
    sanitationSnap.forEach(doc => data.class_sanitation.push({ id: doc.id, ...doc.data() }));

    data.weekly_emulation = [];
    const emulationSnap = await getDocs(collection(db, COLLECTIONS.WEEKLY_EMULATION));
    emulationSnap.forEach(doc => data.weekly_emulation.push({ id: doc.id, ...doc.data() }));

    return data;
  } catch (error) {
    console.error("Lỗi khi xuất dữ liệu:", error);
    throw error;
  }
};

export const deleteAllData = async () => {
  try {
    const collectionsToClear = [
      COLLECTIONS.STUDENTS,
      COLLECTIONS.CLASSES,
      COLLECTIONS.EXTRA_CLASSES,
      COLLECTIONS.EXTRA_CLASS_STUDENTS,
      COLLECTIONS.LINKED_SUBJECTS,
      COLLECTIONS.LINKED_CLASS_STUDENTS,
      COLLECTIONS.VIOLATIONS,
      COLLECTIONS.ATTENDANCE,
      COLLECTIONS.NOTIFICATIONS,
      COLLECTIONS.DAILY_LOGS,
      COLLECTIONS.CLASS_SANITATION,
      COLLECTIONS.WEEKLY_EMULATION
    ];

    for (const col of collectionsToClear) {
      const snap = await getDocs(collection(db, col));
      let batch = writeBatch(db);
      let count = 0;
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
        count++;
        if (count === 500) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }
      if (count > 0) {
        await batch.commit();
      }
    }
    return true;
  } catch (error) {
    console.error("Lỗi khi xóa dữ liệu:", error);
    throw error;
  }
};

export const importDatabase = async (backupData) => {
  try {
    // 1. Wipe current collections
    const collectionsToClear = [
      { name: COLLECTIONS.STUDENTS, data: backupData.students || [] },
      { name: COLLECTIONS.CLASSES, data: backupData.classes || [] },
      { name: COLLECTIONS.EXTRA_CLASSES, data: backupData.extraClasses || backupData.extra_classes || [] },
      { name: COLLECTIONS.EXTRA_CLASS_STUDENTS, data: backupData.extraClassStudents || backupData.extra_class_students || [] },
      { name: COLLECTIONS.LINKED_SUBJECTS, data: backupData.linkedSubjects || backupData.linked_subjects || [] },
      { name: COLLECTIONS.LINKED_CLASS_STUDENTS, data: backupData.linkedClassStudents || backupData.linked_class_students || [] },
      { name: COLLECTIONS.VIOLATIONS, data: backupData.violations || [] },
      { name: COLLECTIONS.ATTENDANCE, data: backupData.attendance || [] },
      { name: COLLECTIONS.NOTIFICATIONS, data: backupData.notifications || [] },
      { name: COLLECTIONS.DAILY_LOGS, data: backupData.daily_logs || [] },
      { name: COLLECTIONS.CLASS_SANITATION, data: backupData.class_sanitation || [] },
      { name: COLLECTIONS.WEEKLY_EMULATION, data: backupData.weekly_emulation || [] },
      { name: 'settings', data: backupData.settings || [] }
    ];

    for (const colObj of collectionsToClear) {
      // Delete all existing
      const snap = await getDocs(collection(db, colObj.name));
      let batch = writeBatch(db);
      let count = 0;
      for (const docSnap of snap.docs) {
        batch.delete(docSnap.ref);
        count++;
        if (count === 500) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }
      if (count > 0) {
        await batch.commit();
      }

      // Write new data
      let writeCount = 0;
      batch = writeBatch(db);
      for (const item of colObj.data) {
        const itemData = { ...item };
        const docId = itemData.id;
        delete itemData.id; 

        const docRef = doc(db, colObj.name, docId);
        batch.set(docRef, itemData);
        writeCount++;
        if (writeCount === 500) {
          await batch.commit();
          batch = writeBatch(db);
          writeCount = 0;
        }
      }
      if (writeCount > 0) {
        await batch.commit();
      }
    }
    return true;
  } catch (error) {
    console.error("Lỗi khi khôi phục dữ liệu:", error);
    throw error;
  }
};

// --- NOTIFICATIONS ---

export const setupForegroundPush = () => {
  if (typeof window !== 'undefined' && messaging && !Capacitor.isNativePlatform()) {
    onMessage(messaging, (payload) => {
      console.log('Message received in foreground: ', payload);
      const notificationTitle = payload.notification?.title || 'Thông báo mới';
      const notificationOptions = {
        body: payload.notification?.body || '',
        icon: '/vite.svg'
      };
      
      // Show a safe toast when the website is open in the foreground
      const toast = document.createElement('div');
      toast.style.position = 'fixed';
      toast.style.top = '20px';
      toast.style.right = '20px';
      toast.style.background = 'var(--primary-color, #4361ee)';
      toast.style.color = 'white';
      toast.style.padding = '15px 20px';
      toast.style.borderRadius = '8px';
      toast.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
      toast.style.zIndex = '9999';
      toast.style.maxWidth = '300px';

      const strongTitle = document.createElement('strong');
      strongTitle.textContent = notificationTitle;
      toast.appendChild(strongTitle);

      if (notificationOptions.body) {
        toast.appendChild(document.createElement('br'));
        const bodySpan = document.createElement('span');
        bodySpan.textContent = notificationOptions.body;
        toast.appendChild(bodySpan);
      }

      document.body.appendChild(toast);
      setTimeout(() => toast.remove(), 5000);

      if (Notification.permission === 'granted') {
        new Notification(notificationTitle, notificationOptions);
      }
    });
  }
};


export const requestNotificationPermission = async (userId) => {
  try {
    if (Capacitor.isNativePlatform()) {
      // Android / iOS Capacitor Push
      let permStatus = await PushNotifications.checkPermissions();
      if (permStatus.receive === 'prompt') {
        permStatus = await PushNotifications.requestPermissions();
      }
      if (permStatus.receive === 'granted') {
        
        try {
          await PushNotifications.createChannel({
            id: 'qlhs_alerts',
            name: 'Cảnh báo Vi phạm',
            description: 'Thông báo có vi phạm mới',
            importance: 5,
            visibility: 1,
            vibration: true,
          });
        } catch (e) {
          console.warn('Could not create channel', e);
        }

        // Add listeners only once
        if (!window.pushListenersRegistered) {
          window.pushListenersRegistered = true;
          PushNotifications.addListener('registration', async (token) => {
            console.log('Push registration success, token: ' + token.value);
            try {
              const userRef = doc(db, COLLECTIONS.USERS, userId);
              await updateDoc(userRef, {
                fcmTokens: arrayUnion(token.value)
              });
            } catch (e) {
              console.error('Lỗi khi lưu token:', e);
            }
          });
          PushNotifications.addListener('registrationError', (error) => {
            console.error('Error on push registration: ' + JSON.stringify(error));
          });
          
          // Also listen for foreground push notifications to show a local notification
          PushNotifications.addListener('pushNotificationReceived', (notification) => {
            console.log('Push received in foreground', notification);
            // Show safe toast for foreground notification
            const toast = document.createElement('div');
            toast.style.position = 'fixed';
            toast.style.top = '20px';
            toast.style.right = '20px';
            toast.style.background = 'var(--primary-color, #4361ee)';
            toast.style.color = 'white';
            toast.style.padding = '15px 20px';
            toast.style.borderRadius = '8px';
            toast.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
            toast.style.zIndex = '9999';
            toast.style.maxWidth = '300px';

            const notifTitle = document.createElement('strong');
            notifTitle.textContent = notification.title || 'Thông báo mới';
            toast.appendChild(notifTitle);

            if (notification.body) {
              toast.appendChild(document.createElement('br'));
              const notifBody = document.createElement('span');
              notifBody.textContent = notification.body;
              toast.appendChild(notifBody);
            }

            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 5000);
          });
        }
        await PushNotifications.register();
      }
    } else {
      // Web Push
      if (!messaging) return;
      const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY || "BHo-r8JpDpkLDUWUy-mBxr1DYa6Dto4BdjwUruByZJRAXA63_5539Pb0dKlHbvgvI2LeChdLQf4Dzyfnxk3YVGI";
      
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        let swRegistration;
        if ('serviceWorker' in navigator) {
          try {
            const swParams = new URLSearchParams({
              apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBwXa8K6417vl6aIF1vig3GVkfXgV5Ju6c",
              authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "viphamhs.firebaseapp.com",
              projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "viphamhs",
              storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "viphamhs.firebasestorage.app",
              messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "117208625100",
              appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:117208625100:web:517913f5db05985b72f769",
              measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-E5M207LRCD"
            });
            swRegistration = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${swParams.toString()}`);
          } catch (swErr) {
            console.warn('Service worker registration error:', swErr);
          }
        }

        const tokenOptions = { vapidKey };
        if (swRegistration) {
          tokenOptions.serviceWorkerRegistration = swRegistration;
        }

        const token = await getToken(messaging, tokenOptions);
        if (token) {
          const userRef = doc(db, COLLECTIONS.USERS, userId);
          await updateDoc(userRef, {
            fcmTokens: arrayUnion(token)
          });
        }
      }
    }
  } catch (error) {
    console.error('Failed to get push token:', error);
  }
};

export const createNotification = async (message, targetRoles, targetClasses = [], data = {}) => {
  try {
    const cleanMessage = sanitizeText(message, 500);
    if (!cleanMessage) {
      return { success: false, error: 'Nội dung thông báo không được để trống.' };
    }

    const notifData = {
      message: cleanMessage,
      targetRoles: Array.isArray(targetRoles) ? targetRoles : (targetRoles ? [targetRoles] : []),
      targetClasses: Array.isArray(targetClasses) ? targetClasses : (targetClasses ? [targetClasses] : []),
      data: data && typeof data === 'object' ? data : {},
      readBy: [],
      createdAt: Date.now()
    };
    const docRef = await addDoc(collection(db, COLLECTIONS.NOTIFICATIONS), notifData);
    
    // Trigger push notification
    try {
      const tokens = [];
      
      // If targetRoles is provided, get users by role
      if (targetRoles && targetRoles.length > 0) {
        const qRole = query(collection(db, COLLECTIONS.USERS), where('role', 'in', targetRoles));
        const roleSnap = await getDocs(qRole);
        roleSnap.forEach(doc => {
          const u = doc.data();
          if (u.fcmTokens && Array.isArray(u.fcmTokens)) {
            tokens.push(...u.fcmTokens);
          }
        });
      }

      // If targetClasses is provided, we need to find homeroom teachers for those classes
      if (targetClasses && targetClasses.length > 0) {
        const qClass = query(collection(db, COLLECTIONS.CLASSES), where('tenlop', 'in', targetClasses));
        const classSnap = await getDocs(qClass);
        
        for (const classDoc of classSnap.docs) {
          const classData = classDoc.data();
          if (classData.homeroomTeacherId) {
            const userRef = doc(db, COLLECTIONS.USERS, classData.homeroomTeacherId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
              const u = userSnap.data();
              if (u.fcmTokens && Array.isArray(u.fcmTokens)) {
                tokens.push(...u.fcmTokens);
              }
            }
          }
        }
      }
      
      const uniqueTokens = [...new Set(tokens)];
      if (uniqueTokens.length > 0) {
        const apiUrl = window.location.hostname === 'localhost' || window.location.hostname.startsWith('192.')
          ? 'https://lax-qlhs.vercel.app/api/sendPush' 
          : '/api/sendPush';
          
        const appSecret = import.meta.env.VITE_APP_PUSH_SECRET || '';
        await fetch(apiUrl, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'x-app-secret': appSecret
          },
          body: JSON.stringify({
            tokens: uniqueTokens,
            title: 'Hệ thống Quản lý học sinh',
            body: message,
            data: data
          })
        }).catch(err => console.error("Error calling sendPush API:", err));
      }
    } catch(err) {
      console.error("Error triggering push:", err);
    }

    return { success: true, id: docRef.id };
  } catch (error) {
    console.error("Lỗi khi tạo thông báo:", error);
    return { success: false, error };
  }
};

export const listenToNotifications = (userRoles, userClass, userName, callback) => {
  const q = query(
    collection(db, COLLECTIONS.NOTIFICATIONS),
    orderBy("createdAt", "desc"),
    limit(50)
  );

  const unsubscribe = onSnapshot(q, (snapshot) => {
    const notifications = [];
    snapshot.forEach((doc) => {
      const data = doc.data();
      // Filter client-side
      const roleMatch = data.targetRoles && data.targetRoles.some(r => userRoles.includes(r));
      const classMatch = userClass && data.targetClasses && data.targetClasses.includes(userClass);
      
      const creator = data.data?.createdBy || data.data?.updatedBy;
      const isCreator = userName && creator && creator === userName;
      
      const isAttendanceEvent = data.data?.type === 'attendance_absence' || data.data?.type === 'attendance_class' || data.data?.type === 'extra_class_absence';
      
      if ((roleMatch || classMatch) && (!isCreator || isAttendanceEvent)) {
        notifications.push({ id: doc.id, ...data });
      }
    });
    callback(notifications);
  }, (error) => {
    console.error("Lỗi khi lắng nghe thông báo:", error);
  });

  return unsubscribe;
};

export const markNotificationAsRead = async (notificationId, userId) => {
  try {
    const docRef = doc(db, COLLECTIONS.NOTIFICATIONS, notificationId);
    await updateDoc(docRef, {
      readBy: arrayUnion(userId)
    });
    return true;
  } catch (error) {
    console.error("Lỗi khi đánh dấu đã đọc:", error);
    return false;
  }
};

export const markAllNotificationsAsRead = async (userId, notificationIds = []) => {
  try {
    const docRefsToUpdate = new Set();

    // 1. Ưu tiên thêm danh sách ID thông báo cụ thể (ví dụ đang hiển thị trên màn hình người dùng)
    if (Array.isArray(notificationIds) && notificationIds.length > 0) {
      notificationIds.forEach(id => {
        if (id) docRefsToUpdate.add(id);
      });
    }

    // 2. Đồng thời quét 300 thông báo MỚI NHẤT theo thời gian giảm dần
    const q = query(
      collection(db, COLLECTIONS.NOTIFICATIONS),
      orderBy("createdAt", "desc"),
      limit(300)
    );
    const snap = await getDocs(q);
    snap.docs.forEach((docSnap) => {
      const data = docSnap.data();
      if (!data.readBy || !data.readBy.includes(userId)) {
        docRefsToUpdate.add(docSnap.id);
      }
    });

    if (docRefsToUpdate.size === 0) {
      return true;
    }

    // 3. Xử lý an toàn theo từng batch (tối đa 400 thao tác / batch để không vượt giới hạn 500 của Firestore)
    const idsArray = Array.from(docRefsToUpdate);
    const BATCH_SIZE = 400;

    for (let i = 0; i < idsArray.length; i += BATCH_SIZE) {
      const chunk = idsArray.slice(i, i + BATCH_SIZE);
      const batch = writeBatch(db);
      chunk.forEach(id => {
        const ref = doc(db, COLLECTIONS.NOTIFICATIONS, id);
        batch.update(ref, {
          readBy: arrayUnion(userId)
        });
      });
      await batch.commit();
    }

    return true;
  } catch (error) {
    console.error("Lỗi khi đánh dấu đã đọc toàn bộ:", error);
    return false;
  }
};

export const getNotificationsPaginated = async (userRoles, userClass, userName, lastDoc = null, limitCount = 20) => {
  try {
    let q;
    const fetchLimit = limitCount * 2; 

    if (lastDoc) {
      q = query(
        collection(db, COLLECTIONS.NOTIFICATIONS),
        orderBy("createdAt", "desc"),
        startAfter(lastDoc),
        limit(fetchLimit)
      );
    } else {
      q = query(
        collection(db, COLLECTIONS.NOTIFICATIONS),
        orderBy("createdAt", "desc"),
        limit(fetchLimit)
      );
    }

    const snapshot = await getDocs(q);
    const notifications = [];
    let newLastDoc = null;

    snapshot.docs.forEach((doc) => {
      const data = doc.data();
      newLastDoc = doc; 
      
      const roleMatch = data.targetRoles && data.targetRoles.some(r => userRoles.includes(r));
      const classMatch = userClass && data.targetClasses && data.targetClasses.includes(userClass);
      
      const creator = data.data?.createdBy || data.data?.updatedBy;
      const isCreator = userName && creator && creator === userName;
      
      const isAttendanceEvent = data.data?.type === 'attendance_absence' || data.data?.type === 'attendance_class';
      
      if ((roleMatch || classMatch) && (!isCreator || isAttendanceEvent)) {
        notifications.push({ id: doc.id, ...data });
      }
    });

    // If we filtered out too many, we just return what we have. 
    // The user can press "Load more" again.
    return {
      notifications: notifications.slice(0, limitCount),
      lastDoc: newLastDoc,
      hasMore: snapshot.docs.length === fetchLimit
    };
  } catch (error) {
    console.error("Lỗi khi tải thông báo phân trang:", error);
    return { notifications: [], lastDoc: null, hasMore: false };
  }
};


// --- DAILY LOGS ---
export const addDailyLog = async (logData) => {
  try {
    const dailyLogsRef = collection(db, COLLECTIONS.DAILY_LOGS);
    const docRef = await addDoc(dailyLogsRef, {
      ...logData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    return { success: true, id: docRef.id };
  } catch (error) {
    console.error("Error adding daily log: ", error);
    return { success: false, error: error.message };
  }
};

export const getDailyLogs = async (startDate, endDate, fetchAll = false) => {
  const sortDesc = (list) =>
    list.sort((a, b) => {
      const dateCmp = String(b.ngay || '').localeCompare(String(a.ngay || ''));
      if (dateCmp !== 0) return dateCmp;
      const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0);
      const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0);
      return bTime - aTime;
    });

  try {
    const dailyLogsRef = collection(db, COLLECTIONS.DAILY_LOGS);
    let q;

    if (fetchAll || startDate === 'all') {
      q = query(dailyLogsRef, orderBy('ngay', 'desc'), orderBy('createdAt', 'desc'));
    } else if (startDate && endDate) {
      q = query(
        dailyLogsRef,
        where('ngay', '>=', startDate),
        where('ngay', '<=', endDate),
        orderBy('ngay', 'desc'),
        orderBy('createdAt', 'desc')
      );
    } else {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const defaultStartDate = thirtyDaysAgo.toISOString().split('T')[0];
      q = query(dailyLogsRef, where('ngay', '>=', defaultStartDate), orderBy('ngay', 'desc'), orderBy('createdAt', 'desc'));
    }

    const querySnapshot = await getDocs(q);
    return sortDesc(querySnapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
  } catch (error) {
    console.warn("Fallback fetching daily logs:", error);
    try {
      const snap = await getDocs(collection(db, COLLECTIONS.DAILY_LOGS));
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (!fetchAll && startDate && endDate && startDate !== 'all') {
        return sortDesc(all.filter((d) => d.ngay && d.ngay >= startDate && d.ngay <= endDate));
      }
      if (!fetchAll && (!startDate || !endDate) && startDate !== 'all') {
        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        const defaultStartDate = thirtyDaysAgo.toISOString().split('T')[0];
        return sortDesc(all.filter((d) => d.ngay && d.ngay >= defaultStartDate));
      }
      return sortDesc(all);
    } catch (err) {
      console.error("Fallback error: ", err);
      return [];
    }
  }
};

export const deleteDailyLog = async (id) => {
  try {
    const logRef = doc(db, COLLECTIONS.DAILY_LOGS, id);
    await deleteDoc(logRef);
    return { success: true };
  } catch (error) {
    console.error("Error deleting daily log: ", error);
    return { success: false, error };
  }
};

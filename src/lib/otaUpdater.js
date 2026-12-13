import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { APP_VERSION, compareVersions } from '../config';

export const OTA_DEFAULT_BASE_URL = 'https://lax-qlhs.vercel.app';
export const OTA_DEFAULT_MANIFEST_URL = `${OTA_DEFAULT_BASE_URL}/ota/manifest.json`;
export const OTA_DEFAULT_BUNDLE_URL = `${OTA_DEFAULT_BASE_URL}/ota/bundle.zip`;

const INSTALLED_OTA_ID_KEY = 'qlhs_installed_ota_id';
const FAILED_OTA_ID_KEY = 'qlhs_ota_failed_id';
const WEB_OTA_SEEN_KEY = 'qlhs_web_ota_seen';

const PAGE_BOOT_AT = Date.now();

const extractSemver = (val) => {
  const match = String(val || '').trim().match(/(\d+(?:\.\d+){1,2})/);
  return match ? match[1] : '';
};

export const appendCacheBustParam = (url, tag) => {
  const cleanUrl = String(url || '').trim();
  if (!cleanUrl) return '';
  try {
    const parsed = new URL(cleanUrl);
    if (tag) {
      parsed.searchParams.set('v', String(tag));
    }
    return parsed.toString();
  } catch {
    const sep = cleanUrl.includes('?') ? '&' : '?';
    return `${cleanUrl}${sep}v=${encodeURIComponent(String(tag || Date.now()))}`;
  }
};

export const fetchServerOtaManifest = async (manifestUrl = OTA_DEFAULT_MANIFEST_URL) => {
  const targetUrl = appendCacheBustParam(manifestUrl, Date.now());
  const res = await fetch(targetUrl, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Không thể tải manifest (${res.status})`);
  }
  const data = await res.json();
  let resolvedBundleUrl = data.bundleUrl || OTA_DEFAULT_BUNDLE_URL;
  if (resolvedBundleUrl.startsWith('/')) {
    const origin = new URL(manifestUrl).origin;
    resolvedBundleUrl = `${origin}${resolvedBundleUrl}`;
  }
  return {
    version: String(data.version || APP_VERSION).trim(),
    buildId: String(data.buildId || '').trim(),
    sha256: String(data.sha256 || '').trim(),
    bundleUrl: resolvedBundleUrl,
    sizeBytes: Number(data.sizeBytes) || 0,
    builtAt: data.builtAt || ''
  };
};

export const getInstalledBundleStatus = async () => {
  let installedBuildId = '';
  try {
    installedBuildId = localStorage.getItem(INSTALLED_OTA_ID_KEY) || '';
  } catch {
    // ignore
  }

  if (!Capacitor.isNativePlatform()) {
    return {
      isNative: false,
      bundleId: 'web',
      activeVersion: APP_VERSION,
      builtinVersion: APP_VERSION,
      installedBuildId
    };
  }

  try {
    const info = await CapacitorUpdater.current();
    return {
      isNative: true,
      bundleId: info?.bundle?.id || 'builtin',
      activeVersion: info?.bundle?.version || info?.native || APP_VERSION,
      builtinVersion: info?.native || APP_VERSION,
      installedBuildId
    };
  } catch (err) {
    console.warn('Could not read CapacitorUpdater.current():', err);
    return {
      isNative: true,
      bundleId: 'builtin',
      activeVersion: APP_VERSION,
      builtinVersion: APP_VERSION,
      installedBuildId
    };
  }
};

export const shouldApplyOtaUpdate = (config, status) => {
  if (!config?.otaBundleUrl || !config?.otaVersion) {
    return { needed: false, reason: 'no_ota_release' };
  }

  const targetVersion = String(config.otaVersion).trim();
  const targetBuildId = String(config.otaBuildId || targetVersion).trim();

  // If native APK itself is below required minimum native version, let APK update modal take precedence
  if (
    status.isNative &&
    config.minNativeVersion &&
    compareVersions(status.builtinVersion || APP_VERSION, config.minNativeVersion) < 0
  ) {
    return { needed: false, reason: 'native_upgrade_required' };
  }

  if (!status.isNative) {
    // On Web / iPhone Safari Add-to-Home-Screen PWA:
    // 1) Reload if vip-admin pushed an update while this session was open/suspended in iOS memory
    // 2) Also reload if cached old version < target otaVersion (guarded by localStorage to avoid loops)
    const seenSession = (() => {
      try {
        return sessionStorage.getItem(WEB_OTA_SEEN_KEY) || '';
      } catch {
        return '';
      }
    })();
    const webInstalledId = (() => {
      try {
        return localStorage.getItem(INSTALLED_OTA_ID_KEY) || '';
      } catch {
        return '';
      }
    })();

    const isOutdatedCachedWeb =
      compareVersions(extractSemver(APP_VERSION) || APP_VERSION, targetVersion) < 0 &&
      webInstalledId !== targetBuildId;

    const isRealtimePush =
      config.otaRequestedAt > PAGE_BOOT_AT &&
      targetBuildId &&
      seenSession !== targetBuildId &&
      webInstalledId !== targetBuildId;

    if (isRealtimePush || isOutdatedCachedWeb) {
      return { needed: true, mode: 'web_reload', targetBuildId };
    }
    return { needed: false, reason: 'web_already_fresh' };
  }

  // Native Capacitor Android/iOS checks
  const currentSemver =
    status.bundleId !== 'builtin'
      ? extractSemver(status.activeVersion) || extractSemver(status.builtinVersion) || APP_VERSION
      : extractSemver(status.builtinVersion) || APP_VERSION;

  const versionCmp = compareVersions(currentSemver, targetVersion);
  if (versionCmp > 0) {
    return { needed: false, reason: 'already_newer' };
  }

  if (status.bundleId !== 'builtin') {
    if (status.activeVersion === targetBuildId || status.installedBuildId === targetBuildId) {
      return { needed: false, reason: 'already_installed' };
    }
  } else if (versionCmp === 0 && status.installedBuildId === targetBuildId) {
    return { needed: false, reason: 'already_installed' };
  }

  return { needed: true, mode: 'native_ota', targetBuildId };
};

export const markWebOtaSeen = (targetBuildId) => {
  try {
    if (targetBuildId) {
      sessionStorage.setItem(WEB_OTA_SEEN_KEY, targetBuildId);
      localStorage.setItem(INSTALLED_OTA_ID_KEY, targetBuildId);
    }
  } catch {
    // ignore
  }
};

export const getFailedOtaBuildId = () => {
  try {
    return localStorage.getItem(FAILED_OTA_ID_KEY) || '';
  } catch {
    return '';
  }
};

const computeArrayBufferSha256Hex = async (buffer) => {
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
};

const resolveOtaChecksum = async (config, downloadUrl) => {
  const provided = String(config?.otaChecksum || '').trim().toLowerCase();
  if (/^[0-9a-f]{64}$/.test(provided)) {
    return provided;
  }

  // Try manifest.json next to bundle.zip
  try {
    const baseBundle = String(config?.otaBundleUrl || '').trim();
    const manifestCandidate = baseBundle.endsWith('/bundle.zip')
      ? baseBundle.replace(/\/bundle\.zip(?:\?.*)?$/i, '/manifest.json')
      : OTA_DEFAULT_MANIFEST_URL;
    const manifest = await fetchServerOtaManifest(manifestCandidate);
    if (/^[0-9a-f]{64}$/i.test(manifest.sha256)) {
      return manifest.sha256.toLowerCase();
    }
  } catch {
    // fallback below
  }

  // Fallback for custom .zip URLs: compute SHA-256 directly via Web Crypto
  const res = await fetch(downloadUrl, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Không thể tải gói cập nhật (HTTP ${res.status})`);
  }
  const buf = await res.arrayBuffer();
  return await computeArrayBufferSha256Hex(buf);
};

export const performInAppOtaUpdate = async (config, onProgress) => {
  if (!Capacitor.isNativePlatform()) {
    window.location.reload();
    return;
  }

  const targetVersion = String(config.otaVersion || APP_VERSION).trim();
  const targetBuildId = String(config.otaBuildId || targetVersion).trim();
  const downloadUrl = appendCacheBustParam(config.otaBundleUrl, targetBuildId);

  let downloadListener = null;
  try {
    downloadListener = await CapacitorUpdater.addListener('download', (state) => {
      if (typeof onProgress === 'function') {
        onProgress(Math.max(0, Math.min(100, Math.round(state?.percent || 0))));
      }
    });

    if (typeof onProgress === 'function') onProgress(5);

    const checksum = await resolveOtaChecksum(config, downloadUrl);

    const bundle = await CapacitorUpdater.download({
      url: downloadUrl,
      version: targetBuildId,
      checksum
    });

    if (!bundle?.id) {
      throw new Error('Gói cập nhật không hợp lệ hoặc bị gián đoạn.');
    }

    if (typeof onProgress === 'function') onProgress(100);

    try {
      localStorage.setItem(INSTALLED_OTA_ID_KEY, targetBuildId);
      localStorage.removeItem(FAILED_OTA_ID_KEY);
    } catch {
      // ignore
    }

    await CapacitorUpdater.set({ id: bundle.id });
  } catch (err) {
    try {
      localStorage.setItem(FAILED_OTA_ID_KEY, targetBuildId);
    } catch {
      // ignore
    }
    throw err;
  } finally {
    if (downloadListener) {
      try {
        await downloadListener.remove();
      } catch {
        // ignore
      }
    }
  }
};

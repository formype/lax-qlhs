import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import { Card, CardBody } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import {
  CloudDownload,
  Save,
  RefreshCw,
  Link as LinkIcon,
  Zap,
  CheckCircle2,
  Smartphone,
  DownloadCloud
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getSystemConfig, updateSystemConfig } from '../lib/firebase';
import { APP_VERSION, compareVersions } from '../config';
import {
  OTA_DEFAULT_BUNDLE_URL,
  OTA_DEFAULT_MANIFEST_URL,
  fetchServerOtaManifest,
  getInstalledBundleStatus
} from '../lib/otaUpdater';

export function ManageUpdates() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [savingOta, setSavingOta] = useState(false);
  const [savingApk, setSavingApk] = useState(false);
  const [fetchingManifest, setFetchingManifest] = useState(false);

  const [deviceStatus, setDeviceStatus] = useState({
    isNative: false,
    bundleId: 'web',
    activeVersion: APP_VERSION,
    builtinVersion: APP_VERSION
  });

  const [serverManifest, setServerManifest] = useState(null);

  const [publishedVersion, setPublishedVersion] = useState('');

  const [otaForm, setOtaForm] = useState({
    otaVersion: APP_VERSION,
    otaBuildId: '',
    otaBundleUrl: OTA_DEFAULT_BUNDLE_URL,
    otaChecksum: '',
    otaNotes: '',
    minNativeVersion: APP_VERSION,
    otaRequestedAt: 0,
    otaRequestedBy: ''
  });

  const [apkForm, setApkForm] = useState({
    latestVersion: APP_VERSION,
    downloadLink: ''
  });

  useEffect(() => {
    if (!user?.role?.includes('vip-admin')) {
      alert('Bạn không có quyền truy cập trang này.');
      navigate('/');
      return;
    }
    loadAll();
  }, [user, navigate]);

  const loadAll = async () => {
    setLoading(true);
    const [config, status] = await Promise.all([
      getSystemConfig(),
      getInstalledBundleStatus()
    ]);

    setDeviceStatus(status);
    setPublishedVersion(config.otaVersion || '');
    setOtaForm({
      otaVersion: config.otaVersion || APP_VERSION,
      otaBuildId: config.otaBuildId || '',
      otaBundleUrl: config.otaBundleUrl || OTA_DEFAULT_BUNDLE_URL,
      otaChecksum: config.otaChecksum || '',
      otaNotes: config.otaNotes || '',
      minNativeVersion: config.minNativeVersion || APP_VERSION,
      otaRequestedAt: Number(config.otaRequestedAt) || 0,
      otaRequestedBy: config.otaRequestedBy || ''
    });

    setApkForm({
      latestVersion: config.latestVersion || APP_VERSION,
      downloadLink: config.downloadLink || ''
    });
    setLoading(false);

    // Tự động kiểm tra gói mới nhất trên Server để admin chỉ cần bấm 1 nút phát hành
    try {
      const manifest = await fetchServerOtaManifest(OTA_DEFAULT_MANIFEST_URL);
      setServerManifest(manifest);
      const isNewerOnServer =
        !config.otaVersion ||
        compareVersions(config.otaVersion, manifest.version) < 0;
      if (isNewerOnServer) {
        setOtaForm((prev) => ({
          ...prev,
          otaVersion: manifest.version || prev.otaVersion,
          otaBuildId: manifest.buildId || prev.otaBuildId,
          otaBundleUrl: manifest.bundleUrl || prev.otaBundleUrl,
          otaChecksum: manifest.sha256 || prev.otaChecksum
        }));
      }
    } catch {
      // Bỏ qua nếu đang offline hoặc server chưa deploy /ota/manifest.json
    }
  };

  const handleFetchServerManifest = async () => {
    setFetchingManifest(true);
    try {
      const manifest = await fetchServerOtaManifest(OTA_DEFAULT_MANIFEST_URL);
      setServerManifest(manifest);
      setOtaForm((prev) => ({
        ...prev,
        otaVersion: manifest.version || prev.otaVersion,
        otaBuildId: manifest.buildId || `${manifest.version}-${Date.now()}`,
        otaBundleUrl: manifest.bundleUrl || OTA_DEFAULT_BUNDLE_URL,
        otaChecksum: manifest.sha256 || ''
      }));
    } catch (err) {
      alert(`Không thể lấy thông tin từ server OTA: ${err.message}`);
    } finally {
      setFetchingManifest(false);
    }
  };

  const handlePublishOta = async () => {
    const cleanVersion = otaForm.otaVersion.trim();
    const cleanUrl = otaForm.otaBundleUrl.trim();
    if (!cleanVersion || !cleanUrl) {
      alert('Vui lòng nhập đầy đủ Phiên bản OTA và Đường dẫn gói cập nhật (.zip).');
      return;
    }

    const releaseBuildId =
      serverManifest?.buildId && serverManifest.version === cleanVersion
        ? `${serverManifest.buildId}-${Date.now().toString(36)}`
        : `${cleanVersion}-${Date.now().toString(36)}`;

    setSavingOta(true);
    let resolvedChecksum = String(otaForm.otaChecksum || '').trim().toLowerCase();
    if (!resolvedChecksum && cleanUrl.includes('/ota/bundle.zip')) {
      try {
        const manifest = await fetchServerOtaManifest(OTA_DEFAULT_MANIFEST_URL);
        if (manifest.sha256) resolvedChecksum = manifest.sha256.toLowerCase();
      } catch {
        // Fallback checksum computation runs on device
      }
    }

    const payload = {
      otaEnabled: true,
      otaVersion: cleanVersion,
      otaBuildId: releaseBuildId,
      otaBundleUrl: cleanUrl,
      otaChecksum: resolvedChecksum,
      otaNotes: otaForm.otaNotes.trim(),
      minNativeVersion: otaForm.minNativeVersion.trim() || APP_VERSION,
      otaRequestedAt: Date.now(),
      otaRequestedBy: user?.fullName || user?.username || 'VIP Admin'
    };

    const res = await updateSystemConfig(payload);
    setSavingOta(false);

    if (res.success) {
      setPublishedVersion(cleanVersion);
      setOtaForm((prev) => ({ ...prev, ...payload }));
      alert('Đã phát lệnh tự động cập nhật In-App! Mọi thiết bị bản cũ sẽ tự cập nhật khi mở app.');
    } else {
      alert('Phát hành thất bại: ' + res.error);
    }
  };

  const handleSaveApkConfig = async () => {
    if (!apkForm.latestVersion || !apkForm.downloadLink) {
      alert('Vui lòng nhập đầy đủ Phiên bản APK mới nhất và Đường dẫn tải xuống.');
      return;
    }

    setSavingApk(true);
    const res = await updateSystemConfig({
      latestVersion: apkForm.latestVersion.trim(),
      downloadLink: apkForm.downloadLink.trim()
    });
    setSavingApk(false);

    if (res.success) {
      alert('Cập nhật thông tin file APK thành công!');
    } else {
      alert('Lưu thất bại: ' + res.error);
    }
  };

  return (
    <>
      <Header title="Quản lý cập nhật" />
      <div className="page-wrapper" style={{ padding: '16px', paddingBottom: '100px', maxWidth: '820px', margin: '0 auto' }}>
        <p className="text-muted" style={{ marginTop: '-8px', marginBottom: '20px' }}>
          Phát hành cập nhật tự động ngay trong ứng dụng (In-App OTA) cho toàn bộ giáo viên và giám thị.
        </p>

        {loading ? (
          <p className="text-center text-muted">Đang tải cấu hình...</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Device Runtime Banner */}
            <Card>
              <CardBody>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Smartphone size={20} className="text-primary" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-color)' }}>
                        Thiết bị hiện tại ({deviceStatus.isNative ? 'Android App' : 'Trình duyệt Web'})
                      </div>
                      <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                        Lõi ứng dụng: <strong>v{deviceStatus.builtinVersion || APP_VERSION}</strong> • Gói đang chạy:{' '}
                        <strong>{deviceStatus.activeVersion}</strong>
                      </div>
                    </div>
                  </div>

                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      background: publishedVersion ? 'rgba(16, 185, 129, 0.14)' : 'rgba(148, 163, 184, 0.16)',
                      color: publishedVersion ? '#059669' : 'var(--text-muted)'
                    }}
                  >
                    <CheckCircle2 size={14} />
                    {publishedVersion ? `Bản phát hành mới nhất: v${publishedVersion}` : 'Chưa phát hành bản OTA nào'}
                  </span>
                </div>
              </CardBody>
            </Card>

            {/* Primary Card: In-App OTA Update */}
            <Card>
              <CardBody>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                    <Zap size={22} style={{ color: '#2563eb', marginTop: '2px' }} />
                    <div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: 'var(--text-color)' }}>
                        Cập nhật tự động In-App (OTA Web Bundle)
                      </h3>
                      <p className="text-muted text-sm mt-1 mb-0">
                        Người dùng không cần tải lại file APK. Ứng dụng tự tải gói web và làm mới tức thì.
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleFetchServerManifest}
                    disabled={fetchingManifest}
                  >
                    <DownloadCloud size={15} className="mr-1" />
                    {fetchingManifest ? 'Đang kiểm tra...' : 'Lấy gói mới từ Server'}
                  </Button>
                </div>

                {serverManifest && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'rgba(37, 99, 235, 0.08)',
                      border: '1px solid rgba(37, 99, 235, 0.25)',
                      fontSize: '0.8rem',
                      marginBottom: '14px',
                      color: 'var(--text-color)'
                    }}
                  >
                    <strong>Đã tìm thấy gói trên Server:</strong> Build <code>{serverManifest.buildId}</code> • Dung lượng{' '}
                    {(serverManifest.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                    {serverManifest.builtAt && (
                      <> • Build lúc {new Date(serverManifest.builtAt).toLocaleString('vi-VN')}</>
                    )}
                  </div>
                )}

                <div className="flex-row gap-4 mb-3 flex-wrap">
                  <div className="form-group flex-1" style={{ minWidth: '180px' }}>
                    <label className="input-label" style={{ fontWeight: 600 }}>Phiên bản OTA mới *</label>
                    <input
                      type="text"
                      className="input-field"
                      value={otaForm.otaVersion}
                      onChange={(e) => setOtaForm({ ...otaForm, otaVersion: e.target.value })}
                      placeholder="VD: 3.0.1"
                    />
                  </div>

                  <div className="form-group flex-1" style={{ minWidth: '180px' }}>
                    <label className="input-label" style={{ fontWeight: 600 }}>Phiên bản APK tối thiểu</label>
                    <input
                      type="text"
                      className="input-field"
                      value={otaForm.minNativeVersion}
                      onChange={(e) => setOtaForm({ ...otaForm, minNativeVersion: e.target.value })}
                      placeholder="VD: 3.0.0"
                    />
                  </div>
                </div>

                <div className="form-group mb-3">
                  <label className="input-label" style={{ fontWeight: 600 }}>Đường dẫn gói cập nhật (.zip) *</label>
                  <div style={{ position: 'relative' }}>
                    <div style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                      <LinkIcon size={15} />
                    </div>
                    <input
                      type="text"
                      className="input-field"
                      value={otaForm.otaBundleUrl}
                      onChange={(e) => setOtaForm({ ...otaForm, otaBundleUrl: e.target.value })}
                      placeholder="https://lax-qlhs.vercel.app/ota/bundle.zip"
                      style={{ paddingLeft: '36px' }}
                    />
                  </div>
                </div>

                <div className="form-group mb-4">
                  <label className="input-label" style={{ fontWeight: 600 }}>Nội dung cập nhật (hiển thị khi đang tải)</label>
                  <input
                    type="text"
                    className="input-field"
                    value={otaForm.otaNotes}
                    onChange={(e) => setOtaForm({ ...otaForm, otaNotes: e.target.value })}
                    placeholder="VD: Bổ sung trang TKB IC3 và tối ưu giao diện mobile..."
                  />
                </div>

                {otaForm.otaRequestedAt > 0 && (
                  <p className="text-xs text-muted mb-3">
                    Lần phát hành gần nhất: <strong>{new Date(otaForm.otaRequestedAt).toLocaleString('vi-VN')}</strong>
                    {otaForm.otaRequestedBy ? ` bởi ${otaForm.otaRequestedBy}` : ''} (Build ID:{' '}
                    <code>{otaForm.otaBuildId || otaForm.otaVersion}</code>)
                  </p>
                )}

                <Button onClick={handlePublishOta} disabled={savingOta} fullWidth>
                  <Zap size={17} className="mr-2" />
                  {savingOta ? 'Đang phát hành...' : 'Yêu cầu tất cả cập nhật In-App'}
                </Button>
              </CardBody>
            </Card>

            {/* Fallback Native APK Card */}
            <Card>
              <CardBody>
                <div className="flex-row gap-3 mb-4" style={{ alignItems: 'flex-start' }}>
                  <CloudDownload size={21} className="text-muted mt-1" />
                  <div>
                    <h3 style={{ fontSize: '0.98rem', fontWeight: 700, margin: 0, color: 'var(--text-color)' }}>
                      Cập nhật lõi ứng dụng (File APK dự phòng)
                    </h3>
                    <p className="text-muted text-sm mt-1 mb-0">
                      Chỉ nâng phiên bản này khi bạn thay đổi cấu hình Android/Plugin gốc và cần người dùng cài lại file APK mới.
                    </p>
                  </div>
                </div>

                <div className="flex-row gap-4 mb-3 flex-wrap">
                  <div className="form-group flex-1" style={{ minWidth: '180px' }}>
                    <label className="input-label" style={{ fontWeight: 600 }}>Phiên bản APK hiện tại (Local)</label>
                    <input
                      type="text"
                      className="input-field"
                      value={APP_VERSION}
                      disabled
                      style={{ background: 'var(--bg-app)', color: 'var(--text-muted)' }}
                    />
                  </div>

                  <div className="form-group flex-1" style={{ minWidth: '180px' }}>
                    <label className="input-label" style={{ fontWeight: 600 }}>Phiên bản APK yêu cầu (Server)</label>
                    <div style={{ position: 'relative' }}>
                      <div style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                        <RefreshCw size={15} />
                      </div>
                      <input
                        type="text"
                        className="input-field"
                        value={apkForm.latestVersion}
                        onChange={(e) => setApkForm({ ...apkForm, latestVersion: e.target.value })}
                        placeholder="VD: 3.1.0"
                        style={{ paddingLeft: '36px' }}
                      />
                    </div>
                  </div>
                </div>

                <div className="form-group mb-4">
                  <label className="input-label" style={{ fontWeight: 600 }}>Đường dẫn tải file APK</label>
                  <div style={{ position: 'relative' }}>
                    <div style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                      <LinkIcon size={15} />
                    </div>
                    <input
                      type="text"
                      className="input-field"
                      value={apkForm.downloadLink}
                      onChange={(e) => setApkForm({ ...apkForm, downloadLink: e.target.value })}
                      placeholder="https://..."
                      style={{ paddingLeft: '36px' }}
                    />
                  </div>
                </div>

                <Button variant="secondary" onClick={handleSaveApkConfig} disabled={savingApk} fullWidth>
                  <Save size={17} className="mr-2" />
                  {savingApk ? 'Đang lưu...' : 'Lưu thông tin APK dự phòng'}
                </Button>
              </CardBody>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

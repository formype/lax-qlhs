import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, Maximize2, X } from 'lucide-react';

export const ABSENCE_REASONS = [
  { value: 'Việc riêng', label: 'Việc riêng' },
  { value: 'Bệnh có GXN', label: 'Bệnh có GXN' },
  { value: 'Bệnh thông thường', label: 'Bệnh thông thường' },
  { value: 'Nhà có tang', label: 'Nhà có tang' },
];

export const SICK_REASONS = [
  { value: 'Bệnh có GXN', label: 'Bệnh có GXN' },
  { value: 'Bệnh thông thường', label: 'Bệnh thông thường' },
];

/**
 * Extracts Google Drive file ID from common Drive URL formats.
 */
function extractDriveFileId(url) {
  if (!url || typeof url !== 'string') return null;
  const pathMatch = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (pathMatch) return pathMatch[1];

  const paramMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (paramMatch) return paramMatch[1];

  const lh3Match = url.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (lh3Match) return lh3Match[1];

  return null;
}

/**
 * Displays a thumbnail preview for uploaded proof images (including Google Drive links)
 * while always preserving the button/link to open the original proof file.
 */
export function ProofImagePreview({ url, localPreview, labelText = 'Mở file minh chứng' }) {
  const [attemptIndex, setAttemptIndex] = useState(0);
  const [allFailed, setAllFailed] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const targetUrl = localPreview || url;

  const candidateSrcs = useMemo(() => {
    if (!targetUrl) return [];
    if (localPreview || targetUrl.startsWith('data:image/')) {
      return [targetUrl];
    }
    const driveId = extractDriveFileId(targetUrl);
    if (driveId) {
      return [
        `https://drive.google.com/thumbnail?id=${driveId}&sz=w1000`,
        `https://lh3.googleusercontent.com/d/${driveId}=w1000`,
        `https://drive.google.com/uc?export=view&id=${driveId}`,
        `https://drive.google.com/uc?id=${driveId}`,
      ];
    }
    return [targetUrl];
  }, [targetUrl, localPreview]);

  useEffect(() => {
    setAttemptIndex(0);
    setAllFailed(false);
  }, [targetUrl]);

  if (!targetUrl) return null;

  const currentSrc = candidateSrcs[attemptIndex] || targetUrl;
  const isExternalLink = typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'));

  const handleImageError = () => {
    if (attemptIndex + 1 < candidateSrcs.length) {
      setAttemptIndex((prev) => prev + 1);
    } else {
      setAllFailed(true);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', marginTop: '6px' }}>
      {!allFailed ? (
        <div
          onClick={() => setIsLightboxOpen(true)}
          title="Nhấn để phóng to ảnh minh chứng"
          style={{
            position: 'relative',
            display: 'inline-block',
            borderRadius: '8px',
            overflow: 'hidden',
            border: '1px solid var(--border-color)',
            backgroundColor: '#f8fafc',
            cursor: 'pointer',
            maxWidth: '100%'
          }}
        >
          <img
            src={currentSrc}
            alt="Ảnh minh chứng"
            onError={handleImageError}
            style={{
              maxWidth: '100%',
              maxHeight: '220px',
              width: 'auto',
              objectFit: 'contain',
              display: 'block',
              margin: '0 auto'
            }}
          />
          <span
            style={{
              position: 'absolute',
              right: '6px',
              bottom: '6px',
              background: 'rgba(15, 23, 42, 0.7)',
              color: '#fff',
              borderRadius: '6px',
              padding: '3px 6px',
              fontSize: '0.7rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px'
            }}
          >
            <Maximize2 size={12} /> Phóng to
          </span>
        </div>
      ) : (
        <p className="text-xs text-muted" style={{ margin: 0 }}>
          Không thể tải bản xem trước ảnh trực tiếp.
        </p>
      )}

      {isExternalLink ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary btn-sm"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ExternalLink size={15} /> {labelText}
        </a>
      ) : (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setIsLightboxOpen(true)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <ExternalLink size={15} /> {labelText}
        </button>
      )}

      {isLightboxOpen && createPortal(
        <div
          onClick={() => setIsLightboxOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <button
            type="button"
            onClick={() => setIsLightboxOpen(false)}
            style={{
              position: 'absolute',
              top: '16px',
              right: '16px',
              background: 'rgba(255, 255, 255, 0.2)',
              color: '#fff',
              border: 'none',
              borderRadius: '50%',
              width: '40px',
              height: '40px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={22} />
          </button>

          {!allFailed ? (
            <img
              src={currentSrc}
              alt="Minh chứng phóng to"
              onClick={(e) => e.stopPropagation()}
              style={{
                maxWidth: '95vw',
                maxHeight: '80vh',
                objectFit: 'contain',
                borderRadius: '8px',
                backgroundColor: '#fff'
              }}
            />
          ) : null}

          {isExternalLink && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="btn btn-primary btn-sm"
              style={{ marginTop: '14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <ExternalLink size={15} /> {labelText}
            </a>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}

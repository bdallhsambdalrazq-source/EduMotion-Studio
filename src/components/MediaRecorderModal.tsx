import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Monitor,
  Square,
  Video,
  X,
} from 'lucide-react';
import type { AppLanguage, Project } from '../types/studio';
import { uploadProjectMedia, uploadSceneAudio } from '../services/api';
import { makeSafeExportFilename } from '../utils/studioLogic';

interface MediaRecorderModalProps {
  isOpen: boolean;
  language: AppLanguage;
  projectId: string;
  activeSceneId: string;
  projectTitle: string;
  onClose: () => void;
  onProjectUpdated: (updated: Project) => void;
}

type CaptureMode = 'screen_mic' | 'camera_mic' | 'screen_only' | 'camera_only';

export function MediaRecorderModal({
  isOpen,
  language,
  projectId,
  activeSceneId,
  projectTitle,
  onClose,
  onProjectUpdated,
}: MediaRecorderModalProps) {
  const isAr = language === 'ar';
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [mode, setMode] = useState<CaptureMode>('screen_mic');
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const stopTracks = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopTracks();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setRecordedBlob(null);
      setPreviewUrl(null);
      setRecording(false);
      setElapsedSec(0);
      setErrorMsg(null);
      setStatusMsg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleStartCapture = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setRecordedBlob(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof MediaRecorder === 'undefined') {
      setErrorMsg(
        isAr
          ? 'التقاط الشاشة أو الكاميرا غير متاح في هذه البيئة.'
          : 'Screen/camera capture is unavailable in this environment.'
      );
      return;
    }

    try {
      const tracks: MediaStreamTrack[] = [];
      let displayStream: MediaStream | null = null;
      let camStream: MediaStream | null = null;

      if (mode === 'screen_mic' || mode === 'screen_only') {
        if (!navigator.mediaDevices.getDisplayMedia) {
          throw new Error(isAr ? 'مشاركة الشاشة غير مدعومة.' : 'Display capture unsupported.');
        }
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        tracks.push(...displayStream.getVideoTracks());
      } else {
        camStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: mode === 'camera_mic',
        });
        tracks.push(...camStream.getTracks());
      }

      if (mode === 'screen_mic') {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
        if (mic) {
          tracks.push(...mic.getAudioTracks());
        }
      }

      const combined = new MediaStream(tracks);
      streamRef.current = combined;
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = combined;
        liveVideoRef.current.play().catch(() => {});
      }

      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : 'video/webm';
      const rec = new MediaRecorder(combined, { mimeType });
      recorderRef.current = rec;
      const startMs = Date.now();

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const finalBlob = new Blob(chunksRef.current, { type: mimeType });
        setRecordedBlob(finalBlob);
        setPreviewUrl(URL.createObjectURL(finalBlob));
        stopTracks();
        setRecording(false);
      };

      rec.start(500);
      setRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec(Math.max(1, Math.round((Date.now() - startMs) / 1000)));
      }, 400);
    } catch (err) {
      stopTracks();
      setRecording(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAr
          ? 'تم رفض إذن الشاشة/الكاميرا أو تعذّر الوصول للجهاز.'
          : 'Capture permission denied or device unavailable.'
      );
    }
  };

  const handleStopCapture = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopTracks();
      setRecording(false);
    }
  };

  const handleSaveToProjectMedia = async () => {
    if (!recordedBlob) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const file = new File(
        [recordedBlob],
        makeSafeExportFilename(`${projectTitle}-capture`, 'webm'),
        { type: recordedBlob.type || 'video/webm' }
      );
      const res = await uploadProjectMedia(projectId, file, 'video');
      onProjectUpdated(res.project);
      setStatusMsg(
        isAr
          ? 'تم حفظ فيديو التسجيل في مكتبة وسائط المشروع بنجاح.'
          : 'Capture video saved to project media assets.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save video');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAudioToScene = async () => {
    if (!recordedBlob) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await uploadSceneAudio(
        projectId,
        activeSceneId,
        recordedBlob,
        Math.max(1, elapsedSec),
        'microphone'
      );
      onProjectUpdated(res.project);
      setStatusMsg(
        isAr ? 'تم ربط الصوت المسجل كتعليق للمشهد الحالي.' : 'Saved audio track to active scene.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to attach scene audio');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="media-capture-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Video className="h-5 w-5 text-red-600" />
            <div>
              <h2
                id="media-capture-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                {isAr ? 'مسجل الشاشة والكاميرا والصوت' : 'Screen, Camera & Mic Recorder'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'سجّل شرحًا حيًا للشاشة أو الكاميرا واحفظه في المشروع أو كتعليق صوتي للمشهد.'
                  : 'Capture screen or webcam directly and attach to project media or scene audio.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                { id: 'screen_mic', icon: Monitor, ar: 'شاشة + صوت', en: 'Screen + Mic' },
                { id: 'camera_mic', icon: Camera, ar: 'كاميرا + صوت', en: 'Camera + Mic' },
                { id: 'screen_only', icon: Monitor, ar: 'شاشة فقط', en: 'Screen Only' },
                { id: 'camera_only', icon: Camera, ar: 'كاميرا فقط', en: 'Camera Only' },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={recording}
                  onClick={() => setMode(opt.id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-bold cursor-pointer ${
                    mode === opt.id
                      ? 'border-red-600 bg-red-50 text-red-800 dark:border-red-400 dark:bg-red-950/50 dark:text-red-200'
                      : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{isAr ? opt.ar : opt.en}</span>
                </button>
              );
            })}
          </div>

          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-slate-300 bg-slate-950 dark:border-slate-700">
            {previewUrl ? (
              <video src={previewUrl} controls className="h-full w-full object-contain" />
            ) : (
              <video
                ref={liveVideoRef}
                muted
                autoPlay
                playsInline
                className="h-full w-full object-contain"
              />
            )}
            {recording && (
              <div className="absolute top-3 start-3 inline-flex items-center gap-1.5 rounded bg-red-700 px-2.5 py-1 font-mono-tabular text-xs font-bold text-white">
                <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
                <span>REC · {elapsedSec}s</span>
              </div>
            )}
          </div>

          {errorMsg && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {errorMsg}
            </p>
          )}
          {statusMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              <span>{statusMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {!recording ? (
              <button
                type="button"
                onClick={handleStartCapture}
                className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-xs font-bold text-white hover:bg-red-800 cursor-pointer"
              >
                <Video className="h-4 w-4" />
                <span>{isAr ? 'بدء التسجيل' : 'Start Recording'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopCapture}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" />
                <span>{isAr ? 'إيقاف التسجيل' : 'Stop Capture'}</span>
              </button>
            )}

            {recordedBlob && previewUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={previewUrl}
                  download={makeSafeExportFilename(`${projectTitle}-capture`, 'webm')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isAr ? 'تنزيل WebM' : 'Download WebM'}</span>
                </a>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveAudioToScene}
                  className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 cursor-pointer"
                >
                  {isAr ? 'حفظ الصوت في المشهد' : 'Attach Audio to Scene'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSaveToProjectMedia}
                  className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {isAr ? 'حفظ الفيديو بالمشروع' : 'Save Video to Project'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

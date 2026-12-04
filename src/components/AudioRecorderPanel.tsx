import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2, UploadCloud } from 'lucide-react';
import type { AppLanguage, Project, Scene } from '../types/studio';
import { formatDurationClock } from '../utils/studioLogic';
import {
  deleteSceneAudio,
  getSceneRecordingUrl,
  uploadSceneAudio,
} from '../services/api';

interface AudioRecorderPanelProps {
  projectId: string;
  scene: Scene;
  language?: AppLanguage;
  onProjectUpdated: (updatedProject: Project) => void;
}

function chooseSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

export function AudioRecorderPanel({
  projectId,
  scene,
  language = 'ar',
  onProjectUpdated,
}: AudioRecorderPanelProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const cleanupMediaResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setMicLevel(0);
  };

  useEffect(() => {
    setErrorMsg(null);
    setStatusMsg(null);
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      cleanupMediaResources();
    };
  }, [scene.id]);

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setErrorMsg(
        language === 'ar'
          ? 'المتصفح الحالي لا يدعم تسجيل الصوت عبر MediaRecorder.'
          : 'Current browser does not support MediaRecorder audio capture.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = chooseSupportedAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const elapsedSec = Math.max(
          1,
          Math.round(((Date.now() - startedAtRef.current) / 1000) * 10) / 10
        );
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: finalMime });
        cleanupMediaResources();
        setIsRecording(false);

        if (audioBlob.size === 0) {
          setErrorMsg(
            language === 'ar'
              ? 'لم يتم التقاط أي بيانات صوتية من الميكروفون.'
              : 'No audio data captured from microphone.'
          );
          return;
        }

        setIsUploading(true);
        try {
          const result = await uploadSceneAudio(
            projectId,
            scene.id,
            audioBlob,
            elapsedSec,
            'microphone'
          );
          onProjectUpdated(result.project);
          setStatusMsg(
            language === 'ar'
              ? 'تم حفظ التسجيل الصوتي داخل مجلد بيانات المشروع.'
              : 'Recording saved inside the project data folder.'
          );
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : language === 'ar'
              ? 'تعذّر حفظ التسجيل الصوتي.'
              : 'Failed to save audio recording.'
          );
        } finally {
          setIsUploading(false);
        }
      };

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateLevel = () => {
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i += 1) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
            rafRef.current = window.requestAnimationFrame(updateLevel);
          };
          rafRef.current = window.requestAnimationFrame(updateLevel);
        }
      } catch {
        // Optional level meter
      }

      startedAtRef.current = Date.now();
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }, 250);

      recorder.start(250);
      setIsRecording(true);
    } catch (err) {
      cleanupMediaResources();
      setIsRecording(false);
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setErrorMsg(
          language === 'ar'
            ? 'تم رفض إذن الميكروفون. يرجى السماح بالوصول للميكروفون من إعدادات المتصفح.'
            : 'Microphone permission denied.'
        );
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setErrorMsg(
          language === 'ar'
            ? 'لم يتم العثور على جهاز ميكروفون متصل.'
            : 'No microphone device found.'
        );
      } else {
        setErrorMsg(
          language === 'ar'
            ? 'تعذّر بدء التسجيل من الميكروفون.'
            : 'Could not start microphone recording.'
        );
      }
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleDeleteAudio = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setIsDeleting(true);
    try {
      const res = await deleteSceneAudio(projectId, scene.id);
      onProjectUpdated(res.project);
      setStatusMsg(
        language === 'ar' ? 'تم حذف التسجيل الصوتي للمشهد.' : 'Scene audio deleted.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : language === 'ar'
          ? 'تعذّر حذف التسجيل الصوتي.'
          : 'Failed to delete audio.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section aria-labelledby="audio-recorder-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3
          id="audio-recorder-heading"
          className="text-xs font-bold text-slate-900 dark:text-slate-100"
        >
          {language === 'ar' ? 'التسجيل المباشر من الميكروفون' : 'Microphone Recording'}
        </h3>
        {isRecording && (
          <span className="font-mono-tabular text-xs font-semibold text-red-700 dark:text-red-400">
            ● {formatDurationClock(recordingSeconds)}
          </span>
        )}
      </div>

      {isRecording && (
        <div className="space-y-1.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              style={{ width: `${Math.max(6, micLevel)}%` }}
              className="h-full bg-red-600 transition-all duration-75"
            />
          </div>
          <p className="text-xs font-medium text-red-700 dark:text-red-400">
            {language === 'ar' ? 'جارٍ التسجيل من الميكروفون...' : 'Recording from microphone...'}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!isRecording ? (
          <button
            type="button"
            onClick={handleStartRecording}
            disabled={isUploading || isDeleting}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 dark:bg-slate-800 dark:hover:bg-blue-600 cursor-pointer"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            <span>
              {scene.audio
                ? language === 'ar'
                  ? 'إعادة التسجيل الصوتي'
                  : 'Re-record Mic'
                : language === 'ar'
                ? 'بدء التسجيل الصوتي'
                : 'Start Mic Recording'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopRecording}
            className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-800 cursor-pointer"
          >
            <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>
              {language === 'ar' ? 'إيقاف وحفظ التسجيل' : 'Stop & Save Recording'}
            </span>
          </button>
        )}

        {isUploading && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400">
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            <span>{language === 'ar' ? 'جارٍ حفظ الملف...' : 'Saving audio...'}</span>
          </span>
        )}
      </div>

      {scene.audio && !isRecording && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/70">
          <audio
            controls
            src={`${getSceneRecordingUrl(projectId, scene.audio.fileName)}?t=${encodeURIComponent(
              scene.audio.recordedAt
            )}`}
            className="h-9 w-full"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono-tabular">
              {scene.audio.fileName} · {(scene.audio.sizeBytes / 1024).toFixed(1)} KB
            </span>
            <button
              type="button"
              onClick={handleDeleteAudio}
              disabled={isDeleting}
              className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline dark:text-red-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isDeleting
                  ? language === 'ar'
                    ? 'جارٍ الحذف...'
                    : 'Deleting...'
                  : language === 'ar'
                  ? 'حذف الصوت'
                  : 'Delete Audio'}
              </span>
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          {statusMsg}
        </p>
      )}
      {errorMsg && (
        <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400">
          {errorMsg}
        </p>
      )}
    </section>
  );
}

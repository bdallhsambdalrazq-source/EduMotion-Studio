import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Scene3DConfig } from '../types/studio';
import {
  apply3DStageAtTime,
  createEducational3DStage,
  detectSoftwareWebGL,
  rebuildEducational3DModel,
  type Educational3DStage,
} from '../utils/threeSceneBuilder';

interface Stage3DLayerProps {
  config: Scene3DConfig;
  localTimeSec: number;
  isPlaying: boolean;
  onRendered?: () => void;
}

export function Stage3DLayer({
  config,
  localTimeSec,
  isPlaying,
  onRendered,
}: Stage3DLayerProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Educational3DStage | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const configRef = useRef<Scene3DConfig>(config);
  const timeRef = useRef<number>(localTimeSec);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const onRenderedRef = useRef<(() => void) | undefined>(onRendered);
  const requestRenderRef = useRef<(() => void) | null>(null);

  const [webglUnavailable, setWebglUnavailable] = useState(false);

  configRef.current = config;
  timeRef.current = localTimeSec;
  isPlayingRef.current = isPlaying;
  onRenderedRef.current = onRendered;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const stage = createEducational3DStage(renderer, configRef.current, width / height);
    stageRef.current = stage;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // fallback below
      }
      frameId = window.setTimeout(cb, 80);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const currentStage = stageRef.current;
        if (currentStage) {
          rebuildEducational3DModel(currentStage, configRef.current);
          apply3DStageAtTime(currentStage, configRef.current, timeRef.current);
          renderer.render(currentStage.scene, currentStage.camera);
          onRenderedRef.current?.();
        }
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      stage.camera.aspect = w / h;
      stage.camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      stage.disposeModel();
      renderer.dispose();
      stageRef.current = null;
      rendererRef.current = null;
      requestRenderRef.current = null;
    };
  }, []);

  // Re-render on demand whenever config or local timeline position changes
  useEffect(() => {
    requestRenderRef.current?.();
  }, [
    config.enabled,
    config.preset,
    config.primaryColor,
    config.secondaryColor,
    config.orbitSpeed,
    config.scale,
    config.offsetX,
    config.offsetY,
    config.keyframes,
    localTimeSec,
    isPlaying,
  ]);

  if (!config.enabled) {
    return null;
  }

  if (webglUnavailable) {
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="rounded-md bg-black/50 px-3 py-1.5 text-xs font-semibold text-white">
          معاينة WebGL ثلاثية الأبعاد غير متاحة في هذا المتصفح
        </span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="stage-3d-canvas-container"
      className="pointer-events-none absolute inset-0 z-0"
    />
  );
}

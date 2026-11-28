'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import mermaid from 'mermaid';
import { toast } from 'sonner';
import {
  exportToPng,
  exportToPdf,
  copyToClipboard,
} from '@/lib/exporter';
import { ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { calculateFitTransform, extractSvgDimensions } from '@/lib/fit-view';

// --- 型定義 --- //
export type MermaidTheme = "default" | "base" | "dark" | "forest" | "neutral" | "null" | undefined;

// --- 定数定義 --- //
const PREVIEW_ELEMENT_ID = 'mermaid-preview-area';
export const sampleCodes = [
  {
    label: 'フローチャート',
    code: `graph LR
    A[要件定義] --> B(設計);
    B --> C{実装};
    C -->|機能A| D[コーディングA];
    C -->|機能B| E[コーディングB];
    D --> F[テストA];
    E --> F[テストA];
    F --> G((リリース));
`,
  },
  {
    label: 'シーケンス図',
    code: `sequenceDiagram
    participant Alice
    participant Bob
    Alice->>John: Hello John, how are you?
    loop Healthcheck
        John->>John: Fight against hypochondria
    end
    Note right of John: Rational thoughts<br/>prevail...
    John-->>Alice: Great!
    John->>Bob: How about you?
    Bob-->>John: Jolly good!
`,
  },
  {
    label: 'ガントチャート',
    code: `gantt
    title A Gantt Diagram
    dateFormat  YYYY-MM-DD
    section Section
    A task           :a1, 2014-01-01, 30d
    Another task     :after a1  , 20d
    section Another
    Task in sec      :2014-01-12  , 12d
    another task      : 24d
`,
  },
];

// --- カスタムフック --- //
export const useMermaid = () => {
  const [code, setCode] = useState(sampleCodes[0].code);
  const [svg, setSvg] = useState('');
  const [mermaidTheme, setMermaidTheme] = useState<MermaidTheme>('default');
  const [scale, setScale] = useState(2);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isRendering, setIsRendering] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const zoomPanPinchRef = useRef<ReactZoomPanPinchRef | null>(null);

  // フィット表示（Fit to View）を実行する関数
  const fitToView = useCallback((animationTime = 0) => {
    if (!zoomPanPinchRef.current) return;
    const instance = zoomPanPinchRef.current.instance;
    const wrapper = instance.wrapperComponent;
    if (!wrapper) return;

    // プレビューコンテナ内のSVG要素を取得
    const container = document.getElementById(PREVIEW_ELEMENT_ID);
    const svgEl = container?.querySelector<SVGSVGElement>('svg');
    const dimensions = extractSvgDimensions(svgEl);

    if (!dimensions || dimensions.width <= 0 || dimensions.height <= 0) {
      zoomPanPinchRef.current.resetTransform(animationTime);
      return;
    }

    const { clientWidth, clientHeight } = wrapper;
    const result = calculateFitTransform(
      clientWidth,
      clientHeight,
      dimensions.width,
      dimensions.height,
      { paddingRatio: 0.92, minScale: 0.02, maxScale: 2.0 }
    );

    zoomPanPinchRef.current.setTransform(
      result.positionX,
      result.positionY,
      result.scale,
      animationTime
    );
  }, []);

  // Mermaid レンダリング処理 (クライアントサイド)
  useEffect(() => {
    let cancelled = false;

    const renderMermaid = async () => {
      setIsRendering(true);
      setErrorMessage(null); // エラーをリセット
      try {
        mermaid.initialize({
          startOnLoad: false,
          theme: mermaidTheme,
          securityLevel: 'strict',
          htmlLabels: false,
          themeVariables: { primaryTextColor: '#000000' },
          flowchart: { useMaxWidth: false },
          sequence: { useMaxWidth: false },
          gantt: { useMaxWidth: false },
        });

        const { svg: svgCode } = await mermaid.render('mermaid-graph-' + Date.now(), code);

        if (!cancelled) {
          setSvg(svgCode);
        }
      } catch (e: unknown) {
        if (!cancelled) {
          const message = e instanceof Error ? e.message : 'Mermaidの描画に失敗しました。';
          setErrorMessage(message);
          setSvg('');
          toast.error('Mermaidの描画に失敗しました。');
        }
      } finally {
        if (!cancelled) {
          setIsRendering(false);
        }
      }
    };

    const timerId = setTimeout(() => {
      if (code) {
        renderMermaid();
      } else {
        setSvg('');
        setErrorMessage(null);
        toast.info('コードが入力されていません。');
      }
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [code, mermaidTheme]);

  // --- ファイル生成・操作関連 --- //

  const createExportHandler = (
    exportFunction: (id: string, scale: number) => Promise<void>,
    successMessage: string,
    errorMessagePrefix: string
  ) => async () => {
    // 1. 直前の transformState を退避
    const prevTransform = zoomPanPinchRef.current?.instance.transformState;

    try {
      if (zoomPanPinchRef.current) {
        // 2. アニメーション時間 0（即時反映）で等倍原寸にリセット
        zoomPanPinchRef.current.setTransform(0, 0, 1, 0);
        // 3. レンダリングツリーの描画確定を2フレーム待機
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        );
      }

      setIsGenerating(true);
      await exportFunction(PREVIEW_ELEMENT_ID, scale);
      toast.success(successMessage);
    } catch (e: unknown) {
      const err = e as { message?: string; name?: string };
      let description = err.message || '';
      if (errorMessagePrefix === 'クリップボードへのコピー' && err.name === 'NotAllowedError') {
        description = 'ブラウザの権限設定でクリップボードへのアクセスを許可してください。';
      }
      toast.error(`${errorMessagePrefix}に失敗しました。`, { description });
    } finally {
      setIsGenerating(false);
      // 4. 成功・失敗に関わらず直前の状態へ即時復元
      if (zoomPanPinchRef.current && prevTransform) {
        zoomPanPinchRef.current.setTransform(
          prevTransform.positionX,
          prevTransform.positionY,
          prevTransform.scale,
          0 // 即時復元
        );
      }
    }
  };

  // SVG保存処理
  const handleSaveSVG = () => {
    try {
      if (!svg) throw new Error('SVGデータがありません。');
      const blob = new Blob([svg], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'diagram.svg';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success('SVGファイルを保存しました。');
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'SVGの保存に失敗しました。';
      toast.error('SVGの保存に失敗しました。', { description: message });
    }
  };

  // PNG保存処理
  const handleSavePNG = createExportHandler(exportToPng, 'PNGファイルを保存しました。', 'PNGの保存');

  // PDF保存処理
  const handleSavePDF = createExportHandler(exportToPdf, 'PDFファイルを保存しました。', 'PDFの保存');

  // クリップボードへのコピー処理
  const handleCopyToClipboard = createExportHandler(copyToClipboard, '画像をクリップボードにコピーしました！', 'クリップボードへのコピー');

  return {
    code, setCode,
    svg,
    mermaidTheme, setMermaidTheme,
    scale, setScale,
    isRendering,
    isGenerating,
    errorMessage,
    handleSaveSVG,
    handleSavePNG,
    handleSavePDF,
    handleCopyToClipboard,
    zoomPanPinchRef,
    fitToView,
  };
};

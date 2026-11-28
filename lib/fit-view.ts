/**
 * フィット表示（Fit to View）計算モジュール
 *
 * コンテナ寸法とSVGの自然寸法から、画面枠内に最適化して収めるための
 * スケールおよび中央揃え座標（positionX, positionY）を計算します。
 */

export interface FitTransformOptions {
  /** 余白比率（例: 0.92 は 8% の余白） */
  paddingRatio?: number;
  /** 最小スケール下限 */
  minScale?: number;
  /** 最大スケール上限（極小図が過度に巨大化するのを防ぐ） */
  maxScale?: number;
}

export interface FitTransformResult {
  scale: number;
  positionX: number;
  positionY: number;
}

/**
 * コンテナとコンテンツの寸法から、最適なスケールと中央揃え座標を算出する純粋関数
 */
export function calculateFitTransform(
  containerWidth: number,
  containerHeight: number,
  contentWidth: number,
  contentHeight: number,
  options: FitTransformOptions = {}
): FitTransformResult {
  const {
    paddingRatio = 0.92,
    minScale = 0.02,
    maxScale = 2.0,
  } = options;

  // ガード: いずれかの寸法が0以下または無効値の場合は等倍中央
  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerHeight) ||
    !Number.isFinite(contentWidth) ||
    !Number.isFinite(contentHeight) ||
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    contentWidth <= 0 ||
    contentHeight <= 0
  ) {
    return { scale: 1, positionX: 0, positionY: 0 };
  }

  // 縦横のスケール比率を計算し、小さい方に合わせる（アスペクト比維持）
  const scaleX = (containerWidth * paddingRatio) / contentWidth;
  const scaleY = (containerHeight * paddingRatio) / contentHeight;
  const rawScale = Math.min(scaleX, scaleY);

  // 最小・最大スケールでクランプ
  const scale = Math.min(Math.max(rawScale, minScale), maxScale);

  // 中央配置のオフセット座標を計算
  const scaledWidth = contentWidth * scale;
  const scaledHeight = contentHeight * scale;

  const positionX = (containerWidth - scaledWidth) / 2;
  const positionY = (containerHeight - scaledHeight) / 2;

  return {
    scale,
    positionX,
    positionY,
  };
}

/**
 * SVG要素から自然寸法（viewBox または自然な幅・高さ）を抽出するヘルパー
 */
export function extractSvgDimensions(svgElement: SVGSVGElement | null | undefined): { width: number; height: number } | null {
  if (!svgElement) return null;

  // 1. viewBox から抽出（Mermaid SVGで最も確実）
  if (svgElement.viewBox && svgElement.viewBox.baseVal && svgElement.viewBox.baseVal.width > 0) {
    return {
      width: svgElement.viewBox.baseVal.width,
      height: svgElement.viewBox.baseVal.height,
    };
  }

  // viewBox 属性文字列パース
  const viewBoxAttr = svgElement.getAttribute('viewBox');
  if (viewBoxAttr) {
    const parts = viewBoxAttr.trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      return {
        width: parts[2],
        height: parts[3],
      };
    }
  }

  // 2. getBBox() によるフォールバック
  try {
    const bbox = svgElement.getBBox();
    if (bbox.width > 0 && bbox.height > 0) {
      return {
        width: bbox.width,
        height: bbox.height,
      };
    }
  } catch {
    // 描画ツリー外などの理由で getBBox が例外を投げるケースを考慮
  }

  // 3. getBoundingClientRect によるフォールバック
  const rect = svgElement.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    return {
      width: rect.width,
      height: rect.height,
    };
  }

  return null;
}

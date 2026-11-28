"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import {
  TransformWrapper,
  TransformComponent,
  ReactZoomPanPinchRef,
} from "react-zoom-pan-pinch";
import { MutableRefObject, useEffect } from "react";

interface PreviewCardProps {
  svg: string;
  isRendering: boolean;
  zoomPanPinchRef: MutableRefObject<ReactZoomPanPinchRef | null>;
  fitToView: (animationTime?: number) => void;
}

export const PreviewCard = ({
  svg,
  isRendering,
  zoomPanPinchRef,
  fitToView,
}: PreviewCardProps) => {
  // SVGが描画されたら、DOMツリーの確定後に自動フィットを実行
  useEffect(() => {
    if (!svg || isRendering) return;
    const rafId = requestAnimationFrame(() => {
      fitToView(0);
    });
    return () => cancelAnimationFrame(rafId);
  }, [svg, isRendering, fitToView]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Preview</CardTitle>
      </CardHeader>
      <CardContent
        id="mermaid-preview-area" // エクスポート機能がこのIDを参照する (:scope > div > div > div)
        className="flex items-start justify-start h-[60vh] overflow-hidden font-noto-sans"
        // HACK: ダークモード時にTailwindの`bg-white`クラスが正しく適用されない問題への対策。
        style={{ backgroundColor: "#f0f0f0" }}
      >
        {isRendering ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span>Rendering...</span>
          </div>
        ) : svg ? (
          <TransformWrapper
            ref={zoomPanPinchRef}
            initialScale={1}
            minScale={0.02}
            maxScale={10}
            centerZoomedOut={true}
            onInit={() => {
              requestAnimationFrame(() => {
                fitToView(0);
              });
            }}
          >
            <TransformComponent
              wrapperStyle={{ width: "100%", height: "100%" }}
            >
              <div
                className="[&>svg]:max-w-none"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </TransformComponent>
          </TransformWrapper>
        ) : (
          <div className="text-muted-foreground">コードを入力してください</div>
        )}
      </CardContent>
    </Card>
  );
};

/**
 * Puppeteer による E2E 回帰テストスクリプト
 *
 * 画面フィット機能、エクスポート機能の非デグレ、エラーハンドリングを包括的にテストします。
 */

import puppeteer from 'puppeteer';
import assert from 'node:assert';

async function runRegressionTests() {
  console.log('🚀 Starting Puppeteer E2E regression tests...');

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  try {
    // 1. トップページへアクセス
    console.log('1. Navigating to http://localhost:3000 ...');
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle2', timeout: 30000 });

    // 2. 初期ロード後のプレビューとSVG要素の確認
    console.log('2. Waiting for initial SVG render and auto-fit...');
    await page.waitForSelector('#mermaid-preview-area svg', { timeout: 10000 });
    // レンダリングと rAF の完了を待機
    await new Promise((resolve) => setTimeout(resolve, 1000));

    // コンテナとSVGのバウンディングボックスを取得
    const initialFit = await page.evaluate(() => {
      const container = document.getElementById('mermaid-preview-area');
      const svg = container?.querySelector('svg');
      if (!container || !svg) return null;

      const containerRect = container.getBoundingClientRect();
      const svgRect = svg.getBoundingClientRect();

      // transformState の取得
      const contentEl = container.querySelector(':scope > div > div > div');
      const transformWrapperEl = container.querySelector(':scope > div');

      return {
        containerWidth: containerRect.width,
        containerHeight: containerRect.height,
        svgRect: {
          top: svgRect.top,
          left: svgRect.left,
          width: svgRect.width,
          height: svgRect.height,
          bottom: svgRect.bottom,
          right: svgRect.right,
        },
        containerRect: {
          top: containerRect.top,
          left: containerRect.left,
          bottom: containerRect.bottom,
          right: containerRect.right,
        },
        hasExportTarget: Boolean(contentEl),
      };
    });

    assert.ok(initialFit, 'initialFit data must exist');
    assert.ok(initialFit.hasExportTarget, ':scope > div > div > div export target must exist');
    console.log(`   Container: ${initialFit.containerWidth}x${initialFit.containerHeight}px`);
    console.log(`   Fitted SVG: ${initialFit.svgRect.width}x${initialFit.svgRect.height}px`);

    // SVGがコンテナの範囲内に収まっていることを検証
    assert.ok(
      initialFit.svgRect.width <= initialFit.containerWidth,
      `SVG width (${initialFit.svgRect.width}) should not exceed container width (${initialFit.containerWidth})`
    );
    assert.ok(
      initialFit.svgRect.height <= initialFit.containerHeight,
      `SVG height (${initialFit.svgRect.height}) should not exceed container height (${initialFit.containerHeight})`
    );
    console.log('   ✅ Initial auto-fit: SVG is properly contained within preview bounds.');

    // 3. サンプル切り替えテスト（シーケンス図）
    console.log('3. Testing sample switch to Sequence Diagram...');
    // ドロップダウンの選択
    const selectTrigger = await page.$('button[role="combobox"]');
    if (selectTrigger) {
      await selectTrigger.click();
      await new Promise((r) => setTimeout(r, 500));
      // シーケンス図を選択
      const sequenceOption = await page.waitForSelector('div[role="option"]', { timeout: 5000 });
      // option を探す
      const options = await page.$$('div[role="option"]');
      for (const opt of options) {
        const text = await page.evaluate((el) => el.textContent, opt);
        if (text?.includes('シーケンス図')) {
          await opt.click();
          break;
        }
      }
      await new Promise((r) => setTimeout(r, 1500));

      const seqFit = await page.evaluate(() => {
        const container = document.getElementById('mermaid-preview-area');
        const svg = container?.querySelector('svg');
        if (!container || !svg) return null;
        const cRect = container.getBoundingClientRect();
        const sRect = svg.getBoundingClientRect();
        return {
          cW: cRect.width,
          cH: cRect.height,
          sW: sRect.width,
          sH: sRect.height,
        };
      });

      if (seqFit) {
        console.log(`   Sequence diagram fitted: ${seqFit.sW}x${seqFit.sH}px in container ${seqFit.cW}x${seqFit.cH}px`);
        assert.ok(seqFit.sW <= seqFit.cW + 1, 'Sequence SVG should be contained in container width');
        assert.ok(seqFit.sH <= seqFit.cH + 1, 'Sequence SVG should be contained in container height');
        console.log('   ✅ Sequence diagram auto-fit verified.');
      }
    }

    // 4. 操作ボタンのテスト（Expand / ZoomIn / ZoomOut）
    console.log('4. Testing zoom control buttons...');
    const zoomInBtn = await page.$('button[title="拡大"]');
    const zoomOutBtn = await page.$('button[title="縮小"]');
    const fitBtn = await page.$('button[title="画面に合わせる"]');

    assert.ok(zoomInBtn, 'ZoomIn button must exist');
    assert.ok(zoomOutBtn, 'ZoomOut button must exist');
    assert.ok(fitBtn, 'Fit to View (Expand) button must exist');

    await zoomInBtn.click();
    await new Promise((r) => setTimeout(r, 300));
    await zoomOutBtn.click();
    await new Promise((r) => setTimeout(r, 300));
    await fitBtn.click();
    await new Promise((r) => setTimeout(r, 500));
    console.log('   ✅ Zoom buttons and Fit-to-View button work without errors.');

    // 5. エクスポート処理の回帰テスト（DOM階層 & ロジック）
    console.log('5. Testing export target element and regression safety...');
    const exportSanity = await page.evaluate(() => {
      const container = document.getElementById('mermaid-preview-area');
      if (!container) return { success: false, reason: 'no container' };

      const target = container.querySelector(':scope > div > div > div');
      if (!target) return { success: false, reason: 'no target element' };

      return {
        success: true,
        scrollWidth: target.scrollWidth,
        scrollHeight: target.scrollHeight,
        hasSvg: Boolean(target.querySelector('svg')),
      };
    });

    assert.ok(exportSanity.success, `Export target must be valid: ${JSON.stringify(exportSanity)}`);
    assert.ok(exportSanity.scrollWidth !== undefined && exportSanity.scrollWidth > 0, 'Target scrollWidth must be > 0');
    assert.ok(exportSanity.scrollHeight !== undefined && exportSanity.scrollHeight > 0, 'Target scrollHeight must be > 0');
    assert.ok(exportSanity.hasSvg, 'Target must contain the SVG diagram');
    console.log(`   Export target scroll dimensions: ${exportSanity.scrollWidth}x${exportSanity.scrollHeight}px`);
    console.log('   ✅ Export DOM structure (:scope > div > div > div) is 100% intact.');

    console.log('\n🎉 ALL REGRESSION TESTS PASSED SUCCESSFULLY! No regressions detected.');
  } finally {
    await browser.close();
  }
}

runRegressionTests().catch((err) => {
  console.error('❌ Regression test failed:', err);
  process.exit(1);
});

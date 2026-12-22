# sono's portfolio

https://snd-07.github.io/ のソースです。[Astro](https://astro.build/) で作っています。

## 開発

Node.js 22.12 以上が必要です。

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # dist/ に出力
npm run preview  # ビルド結果を確認
```

## 公開

`main` に push すると、GitHub Actions（`.github/workflows/deploy.yml`）がビルドして GitHub Pages に公開します。

## 構成

- `src/pages/` … トップページと作品の詳細ページ
- `src/components/home/` … トップページの部品（Hero / Works / WorkCard / About）
- `src/layouts/` … 全ページ共通の `Layout.astro`、詳細ページ用の `WorkLayout.astro`
- `src/data/works.json` … 作品一覧のデータ（画像は `src/assets/` からの相対パス）
- `src/scripts/motifs/` … ファーストビューの3Dモチーフ（three.js）

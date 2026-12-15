# FrameLab 4.6 · 摄影构图工作室

[打开 GitHub Pages](https://oasismiao.github.io/FrameLab/) · [备用网站](https://framelab-miao-42.laceyauk4.chatgpt.site/) · [版本记录](CHANGELOG.md) · [算法说明](ALGORITHMS.md)

手机浏览器打开后，在智能拍摄中允许使用摄像头，或选择已有照片。美学增强可按需开启。

本仓库从 main 分支的 docs 目录发布。更新时运行 `node web.mjs`，将 web 目录中的全部五个文件复制到 docs 并一起提交。保留 docs/.nojekyll。

## 运行

在解压后的项目目录使用 Node.js 22 或更高版本。默认构建使用自带的模型与运行时，无需安装依赖。

- 执行 node web.mjs 会生成 dist/index.html 和 web 目录。前者可直接在 Chrome 或 Edge 中打开，后者供 HTTPS 静态托管使用。源码根目录的 index.html 是可选的开发入口。
- 执行 node serve.mjs 后访问 http://127.0.0.1:5173/ 可在本机调试独立版。手机相机建议在独立浏览器中用 HTTPS 访问并允许权限。
- 发布到 GitHub Pages 时，将 web 目录内的 index.html 和四个 nima-*.txt 放在站点根目录，保持文件名与相对位置。可用本地 Git 提交推送到目标仓库，在 Settings → Pages 选择发布分支与根目录。部署步骤可参考 https://docs.github.com/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site 。

## 操作

构图学堂的 12 张照片默认显示参考线。点击图片可切换，点「用示例练习」可用同一张图重新取景。卡片按 4.0 的方形画框展示，练习页保留完整画幅。三分法示例自带网格，点击可切换落点标记。三分法、中心与对称、对角线、引导线、框架式、黄金分割、三角形、前景层次、S 形曲线、重复与节奏使用本次提供的照片。留白和填充画面沿用原有 Unsplash 作品，来源见 src/credits.json 。

智能拍摄中点选主体、拖动调整取景、滚轮缩放。拖动方向没有余量时会自动略微放大，点「还原」复位。点快门将取景结果送入暗房。暗房常规面板的拖动只移动预览，双击照片或点击倍率可居中。裁剪面板在预览倍率 100% 时拖动改变成片取景，支持撤销。对比和选区工具仍使用各自手势。

美学增强默认关闭。启用后，NIMA 对最多 6 个不同的候选取景打分。缩略图显示美学分，顶部显示评分数量和是否改选。候选较多时可横向滑动。网页首次加载模型需下载约 32 MB 的资源。模型信息与许可见 ATTRIBUTION.md 和 vendor 目录。

## 验证

执行 node --test tests/*.test.js 可运行算法测试。浏览器测试需 Playwright 与 Chrome。构建后可分别运行 node tests/drag.cjs、node tests/study.cjs、node tests/browser.cjs、node tests/camera.cjs、node tests/lab.cjs。相机测试使用模拟视频流。

## 智能拍摄 4.6

自动和人像模式会检测正脸、侧脸和直立行人。人像模式只提供人像取景。侧脸可估计朝向，允许手动纠正。背影、遮挡、暗光或人脸过小时可能漏检，点一下人物可指定主体。只有当两侧边缘持续收拢且内外亮度差一致时才会推荐引导线。S 形和框架保留为手动参考。使用 node tests/portrait.cjs 可检查模拟视频和多张实拍照片的推荐。

取景提示固定在取景区底部中央。接近虚线时快门变绿并显示「推荐拍摄」，轻微抖动无需再移动。白色实线跟踪主体，金色虚线随背景移动。调整机位或短暂遮挡不会立即重选。手动锁定已移除，仍可点重新推荐、指定构图或点选新主体。背景跟踪为二维近似，快速甩动、纹理稀少、强透视或大面积运动时可能暂时停留或漂移。构建后运行 node tests/anchor.cjs 可用模拟视频检查虚线投影。

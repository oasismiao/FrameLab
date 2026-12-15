# 回归检查

在源码目录执行 node --test tests/pipeline.test.js。内置测试仅需要 Node.js 22 及以上版本。

如本机已经有 Playwright 和 Chrome，可在构建后运行 node tests/browser.cjs。此项使用浏览器画布合成移动视频流，不访问物理摄像头。检查权限拒绝与重新开启、轮廓变化、目标锁定、快门、视频轨释放、旋转、自由裁剪与四点校正。参数可指定另一个打包后的 index.html 文件路径。日志输出为模拟环境下的观察，不能代表真机准确率或渲染帧率。

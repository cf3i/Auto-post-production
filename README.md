<p align="center">
  <img src="web/public/og.png" alt="LUMEN — 一张照片，多种可能" width="100%" />
</p>

<h1 align="center">LUMEN</h1>

<p align="center">
  <strong>一张照片，多种可能。</strong><br />
  本地运行的智能调色选片台：经典摄影风格与 Codex 定制方案，同屏挑选，一键全尺寸导出。
</p>

<p align="center">
  <a href="#开始使用">开始使用</a> ·
  <a href="#它如何工作">工作方式</a> ·
  <a href="docs/style-presets.md">风格依据</a> ·
  <a href="docs/architecture.md">技术设计</a>
</p>

---

LUMEN 不是另一个滤镜列表。

你只需放入一张照片，它会准备一组真正不同的色彩方向：一部分来自固定、可复现的经典摄影风格；另一部分由 Codex 阅读这张照片的光线、主体与色彩关系后专门设计。最终决定始终由你做出。

结果页采用单屏选片工作台。大图不会离开视线，底部胶片条负责切换方案；按住即可查看原图，也可以拖动分割线比较前后差异。确定之后，LUMEN 会用同一套调色方案重新渲染原始分辨率文件。

任务状态保存在本地工作目录中。刷新页面或重启服务后，最近任务会恢复；运行中的任务可以取消，失败或取消的任务可以使用原图重试。围绕所选方向生成的 4 个细化版本完全在本地完成，不需要再次等待 Codex。

## 一次完整体验

1. 放入一张 JPEG、PNG 或 TIFF。
2. 选择生成 10、16 或 20 个调色方向。
3. 首批经典方向完成一张就立即出现，Codex 方案随后逐张补入。
4. 收藏候选，用原图分屏或候选 A/B 检查差异。
5. 围绕喜欢的方向快速生成「更自然、明亮、有氛围、克制」4 个版本。
6. 导出所选方案的全分辨率 JPEG。

默认会生成 **16 张候选：8 个画面匹配的经典风格 + 8 个 Codex 定制方案**。

| 数量 | 经典风格 | Codex 定制 |
| ---: | ---: | ---: |
| 10 | 5 | 5 |
| 16（默认） | 8 | 8 |
| 20 | 10 | 10 |

## 两种色彩来源

### 经典摄影风格

内置 12 种固定、可复现的原创参数。Codex 只负责从中选择更适合当前照片的组合；实际预设参数不由它改写。

| 风格 | 色彩方向 |
| --- | --- |
| 杜可风霓虹 | 青绿色暗部、温暖霓虹高光与浓郁黑位 |
| 埃格尔斯顿染印 | 高密度色彩、鲜明红黄与染料转印感 |
| 索尔·雷特雨窗 | 低饱和、柔和反差、冷雾与克制暖意 |
| 克鲁森暮色 | 冷调电影暮色与偏暖环境光 |
| 何藩黑白 | 几何光影、深邃黑位与高反差黑白 |
| 森山大道高反差 | 粗粝、强硬且直接的街头黑白 |
| 亚历克斯·韦伯烈日 | 浓郁色彩、深暗阴影与金色阳光 |
| 路易吉·吉里淡彩 | 柔和反差、抬起黑位与安静粉彩 |
| 哈里·格鲁亚特色块 | 饱和色块、深阴影与电影感光线 |
| 乔尔·迈耶罗维茨海岬 | 开阔蓝色空气、温柔日光与通透层次 |
| 南·戈尔丁亲密暖光 | 暖色混合光、浓郁而直接的亲密感 |
| 川内伦子照度 | 高调柔色、细腻高光与被光浸透的空气 |

这些配置是根据公开资料制作的原创近似，不是摄影师官方预设，也不复制商业产品。摄影师的光线、场景、镜头、胶片与印相工艺无法由一个全局配置完整重现。具体依据见 [风格说明](docs/style-presets.md)。

### Codex 定制方案

Codex 通过仓库内的两个专业 Skill 先阅读主体、光线、色彩和风险，再返回受约束的结构化调色计划。它可以选择基础风格，在安全范围内调整曝光、反差、饱和度、高光、阴影、黑位和白平衡，并为明确可定位的区域加入最多 3 个局部蒙版。

Codex **不编辑像素、不生成成片，也不临时编写图像处理代码**。所有像素处理都交给确定性的调色引擎完成。

## 它如何工作

```mermaid
flowchart LR
    A["输入照片"] --> C["Codex + 项目 Skills 阅读画面"]
    C --> B["从 12 种经典风格中匹配"]
    C --> D["全局参数 + RT-spot 蒙版"]
    B --> E["RawTherapee 渲染"]
    D --> E
    E --> F["10–20 张预览"]
    F --> G["用户选择"]
    G --> H["全分辨率导出"]
```

- **Codex 是调色决策者**：理解画面，选择方向，输出经过校验的 JSON。
- **RawTherapee 是调色引擎**：合并 PP3 配置与局部 RT-spot，实际处理每一个像素。
- **LUMEN 是选择体验**：组织候选、对比原图、复现并导出最终方案。

像素渲染与候选文件管理在本机完成，文件保存在 `outputs/ui-jobs/`，项目没有自建云端上传服务。图片分析由已配置的 Codex 服务完成，因此不应将它理解为完全离线处理。

## 开始使用

### 环境

- Node.js 22 或更新版本
- [Codex CLI](https://developers.openai.com/codex/cli/)
- [RawTherapee CLI](https://rawtherapee.com/)

macOS 会自动检查 `PATH` 和标准 RawTherapee 应用目录。也可以手动指定：

```sh
export RAWTHERAPEE_CLI=/absolute/path/to/rawtherapee-cli
```

### 安装与启动

```sh
npm install --prefix web
npm run doctor
npm run ui
```

随后打开 [http://localhost:3000](http://localhost:3000)。

`npm run ui` 会同时启动界面与本地处理服务。单张上传最大 100 MB；候选预览默认限制为 1600 像素长边，最终导出会重新使用原图分辨率渲染。

## 命令行

不启动界面也可以直接生成候选集：

```sh
npm run variants -- input.jpg --count 16 --output-dir output/input-choices
```

选中某个方案后，以原始分辨率复现：

```sh
npm run select -- output/input-choices/manifest.json \
  --id codex-amber-rain-memory \
  --output output/final.jpg
```

也可以只使用单个模式：

```sh
# 固定预设
npm run grade -- input.jpg --mode preset --preset leiter-rain --output output.jpg

# Codex 自动选择并微调
npm run grade -- input.jpg --mode auto --output output.jpg

# 锁定风格，只允许 Codex 做克制的画面适配
npm run grade -- input.jpg --mode hybrid --preset doyle-neon --output output.jpg
```

## 设计边界

当前版本专注于一件事：**调色**。

- 不裁切、不旋转、不改变构图。
- 不训练自有模型，Codex 作为后端 LLM。
- 不把 LLM 输出直接当作可执行图像代码。
- 所有参数先通过严格 Schema 校验。
- 经典风格与 Codex 方案在界面和数据中明确区分。
- 支持最多 3 个椭圆或矩形 RT-spot；中心颜色/亮度相似度会进一步限制影响范围。
- 当前蒙版不是像素级人物、头发或天空分割，定位不确定时会退回全局调整。

## 开发与验证

```sh
# 后端、契约与处理流程
npm test

# 前端构建与服务端渲染
npm test --prefix web
```

进一步阅读：

- [产品与前后端契约](docs/product-flow.md)
- [架构与引擎边界](docs/architecture.md)
- [经典风格设计依据](docs/style-presets.md)

---

<p align="center">
  <strong>LUMEN</strong><br />
  让机器准备可能，让眼睛做最后的决定。
</p>

import path from "node:path";
import { fileURLToPath } from "node:url";
import { availablePresets } from "../contracts/adjustment-plan.js";

const PRESET_DIRECTORY = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../presets",
);

export const masterPresets = Object.freeze([
  {
    id: "doyle-neon",
    title: "杜可风霓虹",
    intent: "青绿色暗部、温暖霓虹高光与浓郁黑位，形成迷离的都市气息。",
  },
  {
    id: "eggleston-dye",
    title: "埃格尔斯顿染印",
    intent: "借鉴染料转印的浓烈密度，让红色与黄色更鲜明、更有冲击力。",
  },
  {
    id: "leiter-rain",
    title: "索尔·雷特雨窗",
    intent: "低饱和的绘画感色彩、柔和反差与冷雾，在局部保留克制暖意。",
  },
  {
    id: "crewdson-twilight",
    title: "克鲁森暮色",
    intent: "冷调电影暮色与偏暖环境光互相平衡，营造静谧的叙事感。",
  },
  {
    id: "fanho-noir",
    title: "何藩黑白",
    intent: "高反差黑白与深邃几何阴影，突出光线、结构和人物轮廓。",
  },
  {
    id: "moriyama-grit",
    title: "森山大道高反差",
    intent: "粗粝、强硬的高反差黑白，让街头画面呈现紧张而直接的能量。",
  },
  {
    id: "webb-sun",
    title: "亚历克斯·韦伯烈日",
    intent: "浓郁色彩、深暗阴影与金色阳光并置，强化复杂画面的层次感。",
  },
  {
    id: "ghirri-pastel",
    title: "路易吉·吉里淡彩",
    intent: "柔和反差、抬起的黑位和克制粉彩，让日常景物安静而轻盈。",
  },
  {
    id: "gruyaert-chroma",
    title: "哈里·格鲁亚特色块",
    intent: "饱和而克制的色块、深阴影与电影感光线，让平常场景显出强烈的色彩结构。",
  },
  {
    id: "meyerowitz-cape",
    title: "乔尔·迈耶罗维茨海岬",
    intent: "开阔通透的蓝色空气、温柔日光与明亮层次，保留彩色负片般的自然光感。",
  },
  {
    id: "goldin-intimacy",
    title: "南·戈尔丁亲密暖光",
    intent: "保留室内混合光的暖色与浓度，让人物和日常瞬间呈现直接、亲密的气息。",
  },
  {
    id: "kawauchi-illuminance",
    title: "川内伦子照度",
    intent: "被光浸透的轻柔色彩、细腻高光与低反差，让微小日常显得安静而有生命力。",
  },
]);

export function resolvePresetPath(name) {
  if (!availablePresets.includes(name)) throw new Error(`Unknown preset: ${name}`);
  return path.join(PRESET_DIRECTORY, `${name}.pp3`);
}

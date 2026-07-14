import type { Metadata } from "next";
import { ColorStudio } from "./ColorStudio";

export const metadata: Metadata = {
  title: "Lumen — 自动调色工作台",
  description: "上传一张照片，从大师预设与 Codex 定制方案中挑选喜欢的调色。",
};

export default function Home() {
  return <ColorStudio />;
}

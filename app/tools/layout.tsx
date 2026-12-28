import ToolsNav from "./tools-nav";
export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return <main className="site-shell"><div className="reference-site cr-tools-shell"><ToolsNav/>{children}</div></main>;
}

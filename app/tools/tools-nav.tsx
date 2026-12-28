"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Menu, Moon, Sun, X } from "lucide-react";

const links = [["Home", "/#home"], ["About Me", "/#about"], ["Work", "/#work"], ["Services", "/#services"], ["Experience", "/#experience"], ["Tools", "/tools"], ["Contact", "/#contact"]];

export default function ToolsNav() {
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const initial = localStorage.getItem("creativerizz-theme") === "dark";
    document.documentElement.dataset.theme = initial ? "dark" : "light";
    setDark(initial);
  }, []);
  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    localStorage.setItem("creativerizz-theme", next ? "dark" : "light");
  }
  const items = links.map(([label, href]) => <a key={href} href={href} aria-current={href === "/tools" ? "page" : undefined} onClick={() => setOpen(false)}>{label}</a>);
  return <header className={`reference-nav cr-tools-nav${open ? " reference-nav-open" : ""}`}>
    <a className="reference-logo" href="/#home" aria-label="CreativeRizz home"><img src={dark ? "/Logo-dark.svg" : "/Logo.svg"} alt="Rizwan Khan logo" width={150} height={42}/></a>
    <nav className="reference-desktop-links" aria-label="Main navigation">{items}</nav>
    <button className="reference-theme-toggle" type="button" onClick={toggle} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>{dark ? <Sun size={17}/> : <Moon size={17}/>}</button>
    <a className="reference-talk" href="/CV/Rizwan-Khan-CV.pdf" download="Rizwan-Khan-CV.pdf">Download CV <ArrowUpRight size={13}/></a>
    <button className="reference-menu-toggle" type="button" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X size={18}/> : <Menu size={18}/>}</button>
    <div className="reference-mobile-menu">{items}<button className="reference-theme-toggle mobile-theme-toggle" type="button" onClick={toggle} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>{dark ? <Sun size={17}/> : <Moon size={17}/>} {dark ? "Light theme" : "Dark theme"}</button><a href="/CV/Rizwan-Khan-CV.pdf" download="Rizwan-Khan-CV.pdf">Download CV ↗</a></div>
  </header>;
}

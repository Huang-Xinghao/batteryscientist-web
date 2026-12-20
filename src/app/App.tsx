import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { ProjectShortcuts } from "./ProjectShortcuts";
import { useRailPreference } from "./useRailPreference";
import { Alert, Button, Result } from "antd";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { api } from "../api/client";
import { Projects } from "../features/projects/Projects";
import { ModelSettings } from "../features/settings/ModelSettings";
import { Workbench } from "../features/workbench/Workbench";
import { Library } from "../features/library/Library";
import { Laboratory } from "../features/laboratory/Laboratory";
import { motion } from "motion/react";
import { useReducedMotion } from "../components/fx/motion";
import { BrandSymbol } from "../components/BrandSymbol";
import { NavigationIcon } from "../components/NavigationIcon";
import { ChargeTransitionProvider } from "../components/fx/ChargeTransition";
import { Landing } from "../features/landing/Landing";

const navItems = [
  {
    to: "/projects",
    label: "研究项目",
    short: "研究项目",
    icon: <NavigationIcon name="projects" />,
    match: (path: string) => path.startsWith("/projects"),
  },
  {
    to: "/libraries/paradigms",
    label: "电池范式库",
    short: "范式库",
    icon: <NavigationIcon name="paradigms" />,
    match: (path: string) => path === "/libraries/paradigms",
  },
  {
    to: "/libraries/battery",
    label: "电池资源库",
    short: "资源库",
    icon: <NavigationIcon name="resources" />,
    match: (path: string) => path === "/libraries/battery",
  },
  {
    to: "/laboratory",
    label: "物理实验室",
    short: "实验室",
    icon: <NavigationIcon name="laboratory" />,
    match: (path: string) => path.startsWith("/laboratory"),
  },
];

export function App() {
  return (
    <ChargeTransitionProvider>
      <AppRoutes />
    </ChargeTransitionProvider>
  );
}

function AppRoutes() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
    refetchInterval: 30000,
  });
  const location = useLocation();
  const [rail, setRail] = useRailPreference("layout", "open");
  const expanded = rail === "open";
  const [wide, setWide] = useState(
    () => window.matchMedia("(min-width: 1180px)").matches,
  );
  useEffect(() => {
    const screen = window.matchMedia("(min-width: 1180px)");
    const resize = () => setWide(screen.matches);
    screen.addEventListener("change", resize);
    return () => screen.removeEventListener("change", resize);
  }, []);
  const reduced = useReducedMotion();
  // Only animate when the page itself changes, not on query-string updates.
  const routeKey = location.pathname.startsWith("/projects/")
    ? "project"
    : location.pathname;
  if (location.pathname === "/") return <Landing />;
  return (
    <div className={`shell ${expanded ? "rail-open" : ""}`}>
      <aside className="sidebar rail" aria-label="主导航">
        <div className="rail-top">
          <Link
            to="/"
            className="rail-brand"
            aria-label="BatteryScientist 首页"
            title="BatteryScientist"
          >
            <BrandSymbol />
            <strong>BatteryScientist</strong>
          </Link>
          <button
            type="button"
            className="rail-toggle"
            aria-label={expanded ? "收起侧栏" : "展开侧栏"}
            aria-expanded={expanded}
            onClick={() => setRail(expanded ? "compact" : "open")}
          >
            {expanded ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
          </button>
        </div>
        {expanded && (
          <Link className="rail-new" to="/projects#question">
            <PlusOutlined />
            新建研究
          </Link>
        )}
        <nav className="rail-nav">
          {navItems.map((item) => (
            <Link
              key={item.to}
              className={`nav-item rail-link ${item.match(location.pathname) ? "selected" : ""}`}
              to={item.to}
              aria-label={item.label}
              title={item.label}
              aria-current={item.match(location.pathname) ? "page" : undefined}
            >
              {item.icon}
              <span>{item.short}</span>
            </Link>
          ))}
        </nav>
        {wide && expanded && <ProjectShortcuts />}
        <Link
          className={`nav-item rail-link settings-link ${location.pathname === "/settings" ? "selected" : ""}`}
          to="/settings"
          aria-label="工作台设置"
          title="工作台设置"
          aria-current={location.pathname === "/settings" ? "page" : undefined}
        >
          <NavigationIcon name="settings" />
          <span>设置</span>
        </Link>
        <div
          className="sidebar-footer rail-status"
          title={health.isSuccess ? "已连接研究引擎" : "研究引擎未连接"}
        >
          <span
            className={`connection-dot ${health.isSuccess ? "online" : ""}`}
          />
          <span>{health.isSuccess ? "已连接" : "未连接"}</span>
        </div>
      </aside>
      <main
        className={`main-shell ${location.pathname.startsWith("/projects/") ? "workbench-shell" : ""}`}
      >
        {health.isError && (
          <Alert
            className="connection-alert"
            type="error"
            showIcon
            message="无法连接后端服务"
            description="研究服务暂时不可用，请稍后重试。"
            action={<Button onClick={() => health.refetch()}>重试</Button>}
          />
        )}
        <motion.div
          key={routeKey}
          className="route-frame"
          initial={reduced ? false : { opacity: 0, y: 14, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.45, ease: [0.2, 0.9, 0.2, 1] }}
        >
          <Routes location={location}>
            <Route path="/projects" element={<Projects />} />
            <Route
              path="/projects/:id"
              element={<Workbench nodes={health.data?.nodes || []} />}
            />
            <Route
              path="/libraries/paradigms"
              element={<Library kind="paradigms" />}
            />
            <Route
              path="/libraries/battery"
              element={<Library kind="battery" />}
            />
            <Route path="/laboratory" element={<Laboratory />} />
            <Route
              path="/settings"
              element={<ModelSettings health={health.data} />}
            />
            <Route
              path="*"
              element={
                <Result
                  status="404"
                  title="页面不存在"
                  extra={<Link to="/projects">返回研究项目</Link>}
                />
              }
            />
          </Routes>
        </motion.div>
      </main>
    </div>
  );
}

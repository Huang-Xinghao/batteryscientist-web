import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider, theme as antdTheme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { App } from './app/App';
import { RouteError } from './app/RouteError';
import { AuthGate } from './features/auth/AuthGate';
import 'antd/dist/reset.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import 'katex/dist/katex.min.css';
import './app/styles.css';
import './features/workbench/workbench.css';
import './app/monochrome.css';
import './app/theme.css';
import './app/effects.css';
import './app/shell.css';
import './features/workbench/workbench-fx.css';
import './features/workbench/workbench-layout.css';
const router = createBrowserRouter([{ path: '*', element: <App />, errorElement: <RouteError /> }]);
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 3000, refetchOnWindowFocus: true },
    mutations: { retry: false },
  },
});
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ConfigProvider
        locale={zhCN}
        theme={{
          algorithm: antdTheme.darkAlgorithm,
          token: {
            colorPrimary: '#a8d5a2',
            colorInfo: '#a8d5a2',
            colorSuccess: '#48ce94',
            colorWarning: '#ffb547',
            colorError: '#ff6b7a',
            colorLink: '#c1e5b9',
            colorText: '#f2f3f2',
            colorTextSecondary: '#9ba49f',
            colorTextTertiary: '#858e89',
            colorBgBase: '#0d0e0e',
            colorBgLayout: '#0d0e0e',
            colorBgContainer: '#161817',
            colorBgElevated: '#1c1e1d',
            colorBorder: '#414642',
            colorBorderSecondary: '#2b2d2c',
            borderRadius: 9,
            fontFamily:
              "'IBM Plex Sans', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', -apple-system, sans-serif",
          },
          components: {
            Button: { primaryColor: '#0d0e0e', fontWeight: 500 },
            Segmented: { itemSelectedBg: '#252826', trackBg: '#1c1e1d' },
            Tabs: { inkBarColor: '#a8d5a2', itemSelectedColor: '#f2f3f2' },
            Modal: { contentBg: '#161817', headerBg: '#161817' },
            Drawer: { colorBgElevated: '#161817' },
          },
        }}
      >
        <AntApp>
          <AuthGate>
            <RouterProvider router={router} />
          </AuthGate>
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);

// Fade out the boot screen from index.html once the first frame has painted.
requestAnimationFrame(() => {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('is-done');
  setTimeout(() => boot.remove(), 600);
});

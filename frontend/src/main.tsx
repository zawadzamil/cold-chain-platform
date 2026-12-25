import '@ant-design/v5-patch-for-react-19';
import { App as AntApp, ConfigProvider } from 'antd';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { ActorProvider } from './providers/ActorProvider';
import QueryProvider from './providers/QueryProvider';
import { lightTheme } from './theme/light';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider theme={lightTheme}>
      <AntApp>
        <QueryProvider>
          <ActorProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </ActorProvider>
        </QueryProvider>
      </AntApp>
    </ConfigProvider>
  </StrictMode>,
);

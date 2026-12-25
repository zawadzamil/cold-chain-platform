import type { ThemeConfig } from 'antd';
import type { TemperatureZone } from '../types/api';

/** Checked for contrast and colour-blind separation. A label always accompanies the colour. */
export const ZONE_COLOR: Record<TemperatureZone, string> = { FROZEN: '#4263eb', CHILLED: '#0f9d8a' };

export const lightTheme: ThemeConfig = {
  token: {
    colorPrimary: '#1f5fbf',
    colorBgLayout: '#f3f5f8',
    colorText: '#16243a',
    colorTextSecondary: '#53617a',
    colorTextDescription: '#53617a',
    colorSuccess: '#067647',
    colorWarning: '#b54708',
    colorError: '#b42318',
    borderRadius: 8,
    fontFamily: "'Segoe UI', system-ui, -apple-system, Roboto, sans-serif",
  },
  components: {
    Layout: { siderBg: '#12263f', triggerBg: '#12263f', headerBg: '#ffffff' },
    Menu: { darkItemBg: '#12263f', darkItemSelectedBg: '#24476f', darkItemColor: '#c3d0e2' },
    Table: { headerBg: '#f8f9fb' },
  },
};

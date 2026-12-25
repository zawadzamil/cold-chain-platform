import { Typography } from 'antd';
import type { PropsWithChildren, ReactNode } from 'react';

interface Props {
  title: ReactNode;
  subtitle?: ReactNode;
  rightContent?: ReactNode;
}

const PageContentWrapper = ({ title, subtitle, rightContent, children }: PropsWithChildren<Props>) => (
  <>
    <div className="page-heading">
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          {title}
        </Typography.Title>
        {subtitle && <Typography.Text type="secondary">{subtitle}</Typography.Text>}
      </div>
      {rightContent}
    </div>
    {children}
  </>
);

export default PageContentWrapper;

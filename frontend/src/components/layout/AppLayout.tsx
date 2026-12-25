import { AlertOutlined, AuditOutlined, CarOutlined, ExperimentOutlined, InboxOutlined, ReloadOutlined } from '@ant-design/icons';
import { Badge, Button, Layout, Menu, Popconfirm, Select, Tooltip, Typography } from 'antd';
import { Link, Outlet, useLocation } from 'react-router-dom';
import useLiveUpdates from '../../hooks/common/useLiveUpdates';
import { useOverviewQuery } from '../../hooks/fleet/useFleetQuery';
import useSimulatorMutation from '../../hooks/simulator/useSimulatorMutation';
import { MANAGERS, useActor } from '../../providers/ActorProvider';
import { ROUTES } from '../../routes/Routes';

const { Sider, Header, Content } = Layout;

const AppLayout = () => {
  const { pathname } = useLocation();
  const connected = useLiveUpdates();
  const { actor, setActor } = useActor();
  const { data: overview } = useOverviewQuery();
  const { resetMutation } = useSimulatorMutation();

  const items = [
    { key: ROUTES.FLEET, icon: <CarOutlined />, label: <Link to={ROUTES.FLEET}>Fleet</Link> },
    { key: ROUTES.BOOKINGS, icon: <InboxOutlined />, label: <Link to={ROUTES.BOOKINGS}>Bookings</Link> },
    {
      key: ROUTES.INCIDENTS,
      icon: <AlertOutlined />,
      label: (
        <Link to={ROUTES.INCIDENTS}>
          Incidents <Badge count={overview?.openIncidents} size="small" offset={[6, -2]} title="Open incidents" />
        </Link>
      ),
    },
    { key: ROUTES.AUDIT, icon: <AuditOutlined />, label: <Link to={ROUTES.AUDIT}>Audit trail</Link> },
    { key: ROUTES.SIMULATOR, icon: <ExperimentOutlined />, label: <Link to={ROUTES.SIMULATOR}>Simulator</Link> },
  ];
  const selected = items.map(({ key }) => key).filter((key) => key !== ROUTES.FLEET && pathname.startsWith(key));

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider width={220} breakpoint="lg" collapsedWidth={0} zeroWidthTriggerStyle={{ top: 11 }}>
        <div className="app-brand">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          ColdLane
        </div>
        <Menu theme="dark" mode="inline" selectedKeys={selected.length > 0 ? selected : [ROUTES.FLEET]} items={items} />
      </Sider>
      <Layout>
        <Header className="app-header">
          <Badge status={connected ? 'success' : 'error'} text={connected ? 'Live' : 'Reconnecting…'} />
          <Popconfirm
            title="Reset demo data?"
            description="This deletes all bookings, incidents and audit entries."
            okText="Reset"
            onConfirm={() => resetMutation.mutate()}
          >
            <Button icon={<ReloadOutlined />} loading={resetMutation.isPending} aria-label="Reset demo data">
              <span className="hide-on-phone">Reset demo data</span>
            </Button>
          </Popconfirm>
          <Tooltip title="Decisions are recorded under this name. Open a second tab to act as someone else.">
            <span>
              <Typography.Text type="secondary" className="hide-on-phone">
                Acting as{' '}
              </Typography.Text>
              <Select
                aria-label="Acting as"
                value={actor}
                onChange={setActor}
                options={MANAGERS.map((name) => ({ value: name, label: name }))}
                style={{ width: 96 }}
              />
            </span>
          </Tooltip>
        </Header>
        <Content>
          <main className="app-content">
            <Outlet />
          </main>
        </Content>
      </Layout>
    </Layout>
  );
};

export default AppLayout;

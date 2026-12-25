import { ArrowLeftOutlined } from '@ant-design/icons';
import { Card, Empty, Skeleton, Space } from 'antd';
import { Link, useParams } from 'react-router-dom';
import LoadError from '../../components/common/LoadError';
import StatTile from '../../components/common/StatTile';
import StatusTag from '../../components/common/StatusTag';
import RescueCaseCard from '../../components/incidents/RescueCaseCard';
import PageContentWrapper from '../../components/layout/PageContentWrapper';
import { INCIDENT_TYPE_LABEL } from '../../constant/Labels';
import { useIncidentQuery } from '../../hooks/incidents/useIncidentsQuery';
import { ROUTES } from '../../routes/Routes';
import type { IncidentDetail } from '../../types/api';
import { formatDateTime, formatElapsed } from '../../utils/DateUtils';

/** The slowest case, or a dash until every case has reached that point. */
const slowest = ({ cases, openedAt }: IncidentDetail, point: 'plannedAt' | 'approvedAt') => {
  const times = cases.map((rescueCase) => rescueCase[point]);
  if (times.length === 0 || times.includes(null)) return undefined;
  return formatElapsed(Math.max(...(times as number[])) - openedAt);
};

const IncidentDetailView = () => {
  const { id = '' } = useParams();
  const { data: incident, isLoading, error, refetch } = useIncidentQuery(id);
  const back = (
    <Link to={ROUTES.INCIDENTS}>
      <ArrowLeftOutlined /> All incidents
    </Link>
  );

  if (!incident) {
    return (
      <PageContentWrapper title="Incident" subtitle={back}>
        <LoadError error={error} onRetry={() => void refetch()} />
        {isLoading && <Skeleton active />}
      </PageContentWrapper>
    );
  }

  return (
    <PageContentWrapper
      title={
        <Space wrap>
          {`${incident.truck.code}: ${INCIDENT_TYPE_LABEL[incident.type].toLowerCase()}`}
          <StatusTag status={incident.status} />
        </Space>
      }
      subtitle={back}
    >
      <LoadError error={error} onRetry={() => void refetch()} />
      <div className="stat-grid">
        <StatTile title="Opened" value={formatDateTime(incident.openedAt)} />
        <StatTile title="Alerts received" value={incident.alertCount} />
        <StatTile title="Safe plans ready after" value={slowest(incident, 'plannedAt')} />
        <StatTile title="All rescues approved after" value={slowest(incident, 'approvedAt')} />
      </div>
      {incident.cases.map((rescueCase) => (
        <RescueCaseCard key={rescueCase.id} rescueCase={rescueCase} openedAt={incident.openedAt} />
      ))}
      {incident.cases.length === 0 && (
        <Card>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="This truck was carrying nothing, so there is nothing to rescue" />
        </Card>
      )}
    </PageContentWrapper>
  );
};

export default IncidentDetailView;

import { useState } from 'react';
import PageContentWrapper from '../../components/layout/PageContentWrapper';
import ScenarioCard, { type Scenario } from '../../components/simulator/ScenarioCard';

const SCENARIOS: Scenario[] = [
  {
    path: 'surge',
    title: 'Flash surge',
    problem: 'Partners all book one pallet at the same moment, but only 10 frozen slots are left from Dhaka to Sylhet.',
    sizeField: 'requests',
    sizeLabel: 'Partners',
    defaultSize: 200,
    min: 1,
    max: 500,
    statusLabels: { 201: 'Booked', 409: 'Told it is full' },
  },
  {
    path: 'retry-storm',
    title: 'Retry storm',
    problem: 'A partner system times out and sends the same 8-pallet booking again and again, all at once.',
    sizeField: 'copies',
    sizeLabel: 'Copies',
    defaultSize: 100,
    min: 1,
    max: 200,
    statusLabels: { 201: 'Got the confirmation' },
  },
  {
    path: 'alert-storm',
    title: 'Alert flood',
    problem: 'A truck breaks down with two shipments on board and floods dispatch with alerts, each sent twice.',
    sizeField: 'alerts',
    sizeLabel: 'Alerts',
    defaultSize: 100,
    min: 1,
    max: 500,
    statusLabels: { 202: 'Alerts accepted' },
  },
  {
    path: 'dispatcher-conflict',
    title: 'Conflicting dispatchers',
    problem: 'Managers approve competing rescue plans for the same medical cargo in the same second.',
    sizeField: 'managers',
    sizeLabel: 'Managers',
    defaultSize: 20,
    min: 2,
    max: 50,
    statusLabels: { 200: 'Approved', 409: 'Refused' },
  },
];

const SimulatorView = () => {
  const [busy, setBusy] = useState(false);

  return (
    <PageContentWrapper title="Simulator" subtitle="Sends real traffic to the API, then checks the database. Each run replaces the demo data first">
      <div className="scenario-grid">
        {SCENARIOS.map((scenario) => (
          <ScenarioCard key={scenario.path} scenario={scenario} busy={busy} onBusyChange={setBusy} />
        ))}
      </div>
    </PageContentWrapper>
  );
};

export default SimulatorView;

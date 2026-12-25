import { useMutation } from '@tanstack/react-query';
import { App } from 'antd';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../routes/Routes';
import FleetService from '../../services/FleetService';
import type { CreateAlert } from '../../types/api';
import { createId, getErrorMessage } from '../../utils/GenericUtils';

const useAlertMutation = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: (alert: Omit<CreateAlert, 'eventId' | 'recordedAt'>) =>
      FleetService.sendAlert({ ...alert, eventId: createId('console'), recordedAt: Date.now() }),
    onSuccess: ({ incidentId }) => {
      if (incidentId) void navigate(`${ROUTES.INCIDENTS}/${incidentId}`);
      else void message.success('Arrival time updated. No cargo is at risk.');
    },
    onError: (error) => void message.error(getErrorMessage(error)),
  });
};

export default useAlertMutation;

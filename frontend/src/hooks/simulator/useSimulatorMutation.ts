import { useMutation } from '@tanstack/react-query';
import { App } from 'antd';
import SimulatorService from '../../services/SimulatorService';
import { getErrorMessage } from '../../utils/GenericUtils';

const useSimulatorMutation = () => {
  const { message } = App.useApp();
  const onError = (error: unknown) => void message.error(getErrorMessage(error));

  const runMutation = useMutation({
    mutationFn: ({ scenario, data }: { scenario: string; data: Record<string, number> }) => SimulatorService.run(scenario, data),
    onError,
  });
  const resetMutation = useMutation({
    mutationFn: SimulatorService.reset,
    onSuccess: () => void message.success('Demo data reset'),
    onError,
  });

  return { runMutation, resetMutation };
};

export default useSimulatorMutation;

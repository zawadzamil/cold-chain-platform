import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { INCIDENT_QUERY_KEY } from '../../constant/QueryKey';
import { useActor } from '../../providers/ActorProvider';
import IncidentService from '../../services/IncidentService';
import type { RescueCase, RescuePlan } from '../../types/api';
import { getErrorMessage } from '../../utils/GenericUtils';

const useRescueMutation = ({ id, shipment }: RescueCase) => {
  const { message } = App.useApp();
  const { actor } = useActor();
  const queryClient = useQueryClient();
  // Also after a refusal: it means this screen was out of date.
  const onSettled = () => queryClient.invalidateQueries({ queryKey: [INCIDENT_QUERY_KEY.INCIDENT] });
  const onError = (error: unknown) => void message.error(getErrorMessage(error), 6);

  const approveMutation = useMutation({
    mutationFn: ({ plan, version, reason }: { plan: RescuePlan; version: number; reason?: string }) =>
      IncidentService.approve(id, { planId: plan.id, version, actor, reason }),
    onSuccess: () => void message.success(`Rescue approved for ${shipment.reference}`),
    onError,
    onSettled,
  });
  const replanMutation = useMutation({
    mutationFn: () => IncidentService.replan(id),
    onSuccess: ({ plans }) => void message.info(plans.length > 0 ? `${plans.length} safe plans found` : 'Still no safe truck for this cargo'),
    onError,
    onSettled,
  });

  return { approveMutation, replanMutation };
};

export default useRescueMutation;

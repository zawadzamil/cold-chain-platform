import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AUDIT_QUERY_KEY } from '../../constant/QueryKey';
import AuditService from '../../services/AuditService';

const useAuditQuery = (params: { page: number; size: number }) =>
  useQuery({ queryKey: [AUDIT_QUERY_KEY.LOGS, params], queryFn: () => AuditService.getLogs(params), placeholderData: keepPreviousData });

export default useAuditQuery;

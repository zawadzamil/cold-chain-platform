import { AUDIT_LOGS_URL } from '../constant/APIUrl';
import { publicAPI } from '../rest-handlers/publicAPI';
import type { AuditLog, Page } from '../types/api';

class AuditService {
  static async getLogs(params: { page: number; size: number }) {
    const response = await publicAPI.get<Page<AuditLog>>(AUDIT_LOGS_URL, { params });
    return response.data;
  }
}

export default AuditService;

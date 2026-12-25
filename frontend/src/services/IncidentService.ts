import { INCIDENTS_URL, RESCUE_CASES_URL } from '../constant/APIUrl';
import { publicAPI } from '../rest-handlers/publicAPI';
import type { ApproveRescue, IncidentDetail, IncidentStatus, IncidentSummary, Page, RescueCase } from '../types/api';

class IncidentService {
  static async getIncidents(params: { page: number; size: number; status?: IncidentStatus }) {
    const response = await publicAPI.get<Page<IncidentSummary>>(INCIDENTS_URL, { params });
    return response.data;
  }

  static async getIncident(id: string) {
    const response = await publicAPI.get<IncidentDetail>(`${INCIDENTS_URL}/${id}`);
    return response.data;
  }

  static async approve(caseId: string, data: ApproveRescue) {
    const response = await publicAPI.post<RescueCase>(`${RESCUE_CASES_URL}/${caseId}/approve`, data);
    return response.data;
  }

  static async replan(caseId: string) {
    const response = await publicAPI.post<RescueCase>(`${RESCUE_CASES_URL}/${caseId}/replan`);
    return response.data;
  }
}

export default IncidentService;

import { ALERTS_URL, HUBS_URL, OVERVIEW_URL, TRUCKS_URL } from '../constant/APIUrl';
import { publicAPI } from '../rest-handlers/publicAPI';
import type { CreateAlert, Hub, Overview, Truck } from '../types/api';

class FleetService {
  static async getTrucks() {
    const response = await publicAPI.get<Truck[]>(TRUCKS_URL);
    return response.data;
  }

  static async getOverview() {
    const response = await publicAPI.get<Overview>(OVERVIEW_URL);
    return response.data;
  }

  static async getHubs() {
    const response = await publicAPI.get<Hub[]>(HUBS_URL);
    return response.data;
  }

  static async sendAlert(data: CreateAlert) {
    const response = await publicAPI.post<{ alertId: string; incidentId: string | null; duplicate: boolean }>(ALERTS_URL, data);
    return response.data;
  }
}

export default FleetService;

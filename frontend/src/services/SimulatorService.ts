import { SIMULATIONS_URL } from '../constant/APIUrl';
import { publicAPI } from '../rest-handlers/publicAPI';
import type { SimulationReport } from '../types/api';

class SimulatorService {
  static async run(scenario: string, data: Record<string, number>) {
    const response = await publicAPI.post<SimulationReport>(`${SIMULATIONS_URL}/${scenario}`, data);
    return response.data;
  }

  static async reset() {
    await publicAPI.post(`${SIMULATIONS_URL}/reset`);
  }
}

export default SimulatorService;

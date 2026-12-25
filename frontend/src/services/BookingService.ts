import { SHIPMENTS_URL } from '../constant/APIUrl';
import { publicAPI } from '../rest-handlers/publicAPI';
import type { CreateShipment, Page, Shipment, ShipmentStatus } from '../types/api';

export interface ShipmentParams {
  page: number;
  size: number;
  status?: ShipmentStatus;
  searchKey?: string;
}

class BookingService {
  static async getShipments(params: ShipmentParams) {
    const response = await publicAPI.get<Page<Shipment>>(SHIPMENTS_URL, { params });
    return response.data;
  }

  static async createShipment(data: CreateShipment, idempotencyKey: string) {
    const response = await publicAPI.post<Shipment>(SHIPMENTS_URL, data, { headers: { 'Idempotency-Key': idempotencyKey } });
    return response.data;
  }
}

export default BookingService;

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BOOKING_QUERY_KEY } from '../../constant/QueryKey';
import BookingService, { type ShipmentParams } from '../../services/BookingService';

const useBookingsQuery = (params: ShipmentParams) =>
  useQuery({ queryKey: [BOOKING_QUERY_KEY.SHIPMENTS, params], queryFn: () => BookingService.getShipments(params), placeholderData: keepPreviousData });

export default useBookingsQuery;

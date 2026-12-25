import { useMutation } from '@tanstack/react-query';
import BookingService from '../../services/BookingService';
import type { CreateShipment } from '../../types/api';

const useBookingMutation = () =>
  useMutation({
    mutationFn: ({ data, idempotencyKey }: { data: CreateShipment; idempotencyKey: string }) => BookingService.createShipment(data, idempotencyKey),
  });

export default useBookingMutation;

import axios from 'axios';
import { BASE_URL } from '../constant/APIUrl';

export const publicAPI = axios.create({ baseURL: BASE_URL, timeout: 60_000 });

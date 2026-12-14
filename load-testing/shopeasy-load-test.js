import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '1m',
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<2000'],
  },
};

const BASE_URL = __ENV.BASE_URL ||
  'https://shopeasy-backend-31no.onrender.com';

export default function () {
  const products = http.get(`${BASE_URL}/api/products`, {
    tags: { endpoint: 'products' },
    timeout: '20s',
  });

  check(products, {
    'Products API returns 200': (r) => r.status === 200,
  });

  sleep(1);

  const orders = http.get(`${BASE_URL}/api/orders`, {
    tags: { endpoint: 'orders' },
    timeout: '20s',
  });

  check(orders, {
    'Orders API returns 200': (r) => r.status === 200,
  });

  sleep(1);
}

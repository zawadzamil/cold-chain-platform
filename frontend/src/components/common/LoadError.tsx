import { Alert, Button } from 'antd';
import { getErrorMessage } from '../../utils/GenericUtils';

const LoadError = ({ error, onRetry }: { error: unknown; onRetry: () => void }) =>
  error ? (
    <Alert
      type="error"
      showIcon
      message={getErrorMessage(error)}
      action={
        <Button size="small" onClick={onRetry}>
          Try again
        </Button>
      }
      style={{ marginBottom: 16 }}
    />
  ) : null;

export default LoadError;

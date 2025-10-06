-- Fix the token audit trigger to use valid severity values
-- The audit_logs table only accepts 'info', 'warning', 'critical'
-- but the trigger was using 'medium' which is invalid

DROP TRIGGER IF EXISTS token_changes_audit ON supported_tokens;
DROP FUNCTION IF EXISTS log_token_changes();

-- Recreate the trigger function with correct severity values
CREATE OR REPLACE FUNCTION log_token_changes()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Changed severity from 'medium' to 'info'
    INSERT INTO audit_logs (user_id, action, severity, details)
    VALUES (
      auth.uid(),
      'token_added',
      'info',
      jsonb_build_object(
        'token_mint', NEW.mint_address,
        'symbol', NEW.symbol,
        'name', NEW.name
      )
    );
  ELSIF TG_OP = 'UPDATE' THEN
    -- Changed severity from 'medium' to 'info'
    INSERT INTO audit_logs (user_id, action, severity, details)
    VALUES (
      auth.uid(),
      'token_updated',
      'info',
      jsonb_build_object(
        'token_mint', NEW.mint_address,
        'changes', jsonb_build_object(
          'is_active', NEW.is_active
        )
      )
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Recreate the trigger
CREATE TRIGGER token_changes_audit
  AFTER INSERT OR UPDATE ON supported_tokens
  FOR EACH ROW
  EXECUTE FUNCTION log_token_changes();

-- Create a function to delete a match by ID
-- This function will be called from the admin actions to ensure proper deletion
CREATE OR REPLACE FUNCTION delete_match_by_id(match_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Delete the match directly
  DELETE FROM matches WHERE id = match_id;
  
  -- Check if the deletion was successful
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match with ID % not found or could not be deleted', match_id;
  END IF;
END;
$$;

-- Grant execute permission to authenticated users (admin check is done in the app)
GRANT EXECUTE ON FUNCTION delete_match_by_id(UUID) TO authenticated;

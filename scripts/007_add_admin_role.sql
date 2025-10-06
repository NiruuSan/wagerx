-- Add admin role column to profiles table
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_admin BOOLEAN DEFAULT FALSE;

-- Add banned status column to profiles table
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_banned BOOLEAN DEFAULT FALSE;

-- Add banned_at timestamp
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS banned_at TIMESTAMP WITH TIME ZONE;

-- Add banned_reason text field
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS banned_reason TEXT;

-- Set the admin user (neilbissaud@gmail.com)
-- First, we need to find the user_id from auth.users and update their profile
DO $$
DECLARE
    admin_user_id UUID;
BEGIN
    -- Get the user ID for the admin email
    SELECT id INTO admin_user_id 
    FROM auth.users 
    WHERE email = 'neilbissaud@gmail.com';
    
    -- If user exists, set them as admin
    IF admin_user_id IS NOT NULL THEN
        UPDATE profiles 
        SET is_admin = TRUE 
        WHERE id = admin_user_id;
        
        RAISE NOTICE 'Admin role granted to user: %', admin_user_id;
    ELSE
        RAISE NOTICE 'User with email neilbissaud@gmail.com not found';
    END IF;
END $$;

-- Create index for faster admin checks
CREATE INDEX IF NOT EXISTS idx_profiles_is_admin ON profiles(is_admin) WHERE is_admin = TRUE;
CREATE INDEX IF NOT EXISTS idx_profiles_is_banned ON profiles(is_banned) WHERE is_banned = TRUE;

import { Keypair } from '@solana/web3.js';
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase client
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function generateTreasuryWallet() {
  try {
    console.log('[v0] Generating new Solana keypair for treasury...');
    
    // Generate a new Solana keypair
    const keypair = Keypair.generate();
    
    // Get the public key (address)
    const publicKey = keypair.publicKey.toBase58();
    
    const privateKey = Buffer.from(keypair.secretKey).toString('base64');
    
    console.log('[v0] Generated wallet address:', publicKey);
    console.log('[v0] Private key (KEEP THIS SECURE!):', privateKey);
    
    // Check if treasury record exists
    const { data: existingTreasury, error: fetchError } = await supabase
      .from('treasury')
      .select('*')
      .single();
    
    if (fetchError && fetchError.code !== 'PGRST116') {
      throw fetchError;
    }
    
    if (existingTreasury) {
      // Update existing treasury record
      console.log('[v0] Updating existing treasury record...');
      const { error: updateError } = await supabase
        .from('treasury')
        .update({
          wallet_address: publicKey,
          wallet_private_key: privateKey,
          updated_at: new Date().toISOString()
        })
        .eq('id', existingTreasury.id);
      
      if (updateError) throw updateError;
      console.log('[v0] Treasury wallet updated successfully!');
    } else {
      // Create new treasury record
      console.log('[v0] Creating new treasury record...');
      const { error: insertError } = await supabase
        .from('treasury')
        .insert({
          balance: 0,
          wallet_address: publicKey,
          wallet_private_key: privateKey
        });
      
      if (insertError) throw insertError;
      console.log('[v0] Treasury wallet created successfully!');
    }
    
    console.log('\n=== TREASURY WALLET SETUP COMPLETE ===');
    console.log('Public Address:', publicKey);
    console.log('Private Key (Base64):', privateKey);
    console.log('\n⚠️  IMPORTANT: Save the private key securely!');
    console.log('You can view it anytime in the Treasury Management page.');
    
  } catch (error) {
    console.error('[v0] Error generating treasury wallet:', error);
    throw error;
  }
}

// Run the script
generateTreasuryWallet();

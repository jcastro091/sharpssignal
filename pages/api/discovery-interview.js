import { getServerUser } from '../../lib/authServer';
import { createSupabaseServiceClient } from '../../lib/supabaseServer';
const { createInterviewHandler } = require('../../lib/interviewConsent.cjs');
export default createInterviewHandler({getServerUser, createSupabaseServiceClient});

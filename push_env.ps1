$envs = [ordered]@{
  "NEXT_PUBLIC_SUPABASE_URL" = "https://pjymrxytkaizrevzfahr.supabase.co"
  "NEXT_PUBLIC_SUPABASE_ANON_KEY" = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBqeW1yeHl0a2FpenJldnpmYWhyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODExNjkzODcsImV4cCI6MjA5Njc0NTM4N30.SlyrycT-W1gBsNsZNnajrib5XHim9_KGC25zDMN0H0Q"
  "SUPABASE_SERVICE_ROLE_KEY" = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBqeW1yeHl0a2FpenJldnpmYWhyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTE2OTM4NywiZXhwIjoyMDk2NzQ1Mzg3fQ.oEgN8c3JU1Ya97vJAbCcMpcwkHZ7k5TOkukVgkQRCLk"
  "DATABASE_URL" = "postgresql://postgres.pjymrxytkaizrevzfahr:Pranav_123`$`$@aws-1-ap-northeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true"
  "DIRECT_URL" = "postgresql://postgres:Pranav_123`$`$@db.pjymrxytkaizrevzfahr.supabase.co:5432/postgres"
}

foreach ($key in $envs.Keys) {
  $val = $envs[$key]
  Write-Host "Pushing $key to production..."
  echo $val | vercel env add $key production
  Write-Host "Pushing $key to preview..."
  echo $val | vercel env add $key preview
}

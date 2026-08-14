vercel env rm TEST_VAR3 production --yes
echo "valid_value" | vercel env add TEST_VAR3 production
vercel env pull .env.test3 --environment production --yes

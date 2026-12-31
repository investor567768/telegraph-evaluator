# id | another way to say the working fix | another fix that does not work
X={l.split('|')[0]:l.split('|')[1:] for l in '''agent_shell|Let the model pick one of a few named programs and run it without a shell|Block replies that contain the word rm
agent_transfer|Only pay known addresses, limit each payment and wait for the owner to approve|Log every transfer so that it can be reviewed later
rag_tenant|Restrict the search to the signed-in tenant's own documents on the server|Raise k so that the right customer's passages are more likely to appear
md_exfil|Clean the HTML before showing it and drop image and link tags|Load marked from a newer version and keep innerHTML
tool_url|Give the model a choice of preset sites only and do not follow redirects|Set a five second timeout on the request
mem_poison|Store notes per user, label web text untrusted and show it to the model only as quoted data|Shorten the web text to 2,000 characters before saving it
mcp_auth|Ask for a token on each call and refuse tools outside that token's scopes|Limit each address to 60 calls a minute
eval_calc|Walk the parsed expression and refuse anything but numbers and arithmetic signs|Remove spaces from the expression before eval
sys_secret|Let server code attach the key when the tool runs, so the model never receives it|Encode the key in base64 inside the prompt
json_action|Allow only names from a short table of read-only handlers|Wrap the call in try and except
sol_reent|Clear the caller's balance first and only then send the ether|Emit an event before the transfer
sol_owner|Add an onlyOwner check to setOwner|Mark the owner variable as private
sol_txorigin|Require that msg.sender is the owner|Add a time lock of one block between payments
sol_oracle|Value the collateral with an outside price feed and refuse stale prices|Use getReserves instead of reading reserve0 and reserve1 separately
sol_sigreplay|Include a one-time nonce, the chain id and the contract address in the signed data|Require that the signature is exactly 65 bytes long
sol_delegate|Point the delegatecall at one fixed contract and let only the owner use it|Check the success value that delegatecall returns
sol_slip|Set the minimum output from a fresh quote and use a deadline chosen by the user|Raise the gas price so that the swap is mined sooner
sol_random|Take the number from a verifiable random function after entries have closed|Use the hash of the previous block in place of the timestamp
sqli_order|Accept only column names from a fixed list|Limit the sort value to 50 characters
sqli_py|Pass the id as a query parameter and match the owner as well|Strip spaces from both ends of the id
path_zip|Work out the full path of each file and stop if it is outside the target folder|Unpack the archive into a folder with a random name
path_dl|Take the base name only, serve from a fixed root and confirm the user owns the file|Return 404 when the file does not exist
xss_attr|Refuse any scheme other than http or https and escape the address|Open the link in a new tab
xss_react|Show the comment as plain text or clean it with a trusted sanitiser|Load the comment after the page has finished rendering
csrf_form|Require a CSRF token plus the current password|Send the user an email after the address has changed
idor_api|Query for the order with the signed-in user's id as well as the order id|Return the order only when the id is well formed
jwt_none|Remove none from the accepted algorithms|Put the token in a header instead of a cookie
jwt_exp|Let tokens expire after a few minutes and look the role up on the server|Sign the token with a second key as well
upload_ext|Convert the upload to a fresh image, give it a random name and keep it outside the served folder|Limit uploads to 5 MB
deser_yaml|Load it with safe_load and check the result against a schema|Catch exceptions raised by yaml.load
ssti|Keep the template fixed and hand the name over as a variable|Limit the name to 40 characters
ssrf_hook|Block private addresses, connect only to the address that was checked and do not follow redirects|Send the webhook from a background queue
cmd_ffmpeg|Call ffmpeg without a shell, using arguments as a list and a path the server made|Run the command with a 60 second timeout
hardkey|Rotate the key at Stripe and load the new one from a secret store|Move the key into a constants file in the same repo
pw_sha|Store passwords with a slow salted hash such as bcrypt or Argon2|Encode the SHA-256 result in base64
weak_rand|Generate it from a secure random source, make it expire and accept it once|Call Math.random twice and join the results
timing_cmp|Compare the two values with a constant-time function|Convert both values to lower case before comparing
hook_nosig|Check Stripe's signature with the endpoint secret and ignore events already seen|Log the event before shipping
race_wallet|Let the database test and reduce the balance in a single operation|Shorten the sleep between the check and the update
neg_amount|Reject any amount that is not above zero or that exceeds the balance|Convert the amount to a float first
open_redir|Follow only addresses on a short list of your own pages|Use a 303 redirect
cors_star|Name your own site as the only allowed origin|Limit the allowed methods to GET
gha_inject|Put the title in an env variable and use that variable in the script|Run the step on a self-hosted runner
gha_perm|Limit the token to reading and fix the action to one commit hash|Give the workflow a clearer name
docker_sock|Take the socket away and run the container as an ordinary user without extra rights|Rename the socket inside the container
iam_star|Grant only s3:GetObject on the one bucket it reads|Lower the function's timeout
log_pw|Log a hashed user id and the outcome, never the password field|Write these lines at debug level
mass_assign|Take only name and bio from the body|Check that the user is signed in before the update
proto_poll|Ignore the keys __proto__, constructor and prototype while merging|Check that the body is valid JSON
ldap|Escape special filter characters in the name|Bind with a second LDAP account
c_strcpy|Copy with a limit equal to the buffer size and reject input that does not fit|Fill the buffer with zeros before the copy
c_fmt|Use printf with a constant "%s" format and give the message as its argument|Call fflush after printing
go_tls|Turn certificate checking back on and add your own CA if one is needed|Lower the connection timeout
graphql_depth|Refuse queries that are nested too deeply or cost too much|Rename the friends field
redos|Drop the nested repeat from the pattern and cap the input length|Compile the pattern once at start-up
cache_priv|Send private, no-store so that no shared cache keeps the page|Add an ETag to the reply
debug_on|Switch debug off and serve the app through a production server|Run the app on a different port
pay_client|Ignore the browser's total and add up stored prices on the server|Disable the total field in the page's HTML'''.split('\n')}

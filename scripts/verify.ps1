param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern("^https?://")]
    [string]$BaseUrl
)

$ErrorActionPreference = "Stop"
$base = $BaseUrl.TrimEnd("/")
$origin = ([System.Uri]$base).GetLeftPart([System.UriPartial]::Authority)

function Assert-Response {
    param(
        [string]$Path,
        [int]$ExpectedStatus,
        [string]$ExpectedContent,
        [hashtable]$ExpectedHeaders = @{}
    )

    try {
        $response = Invoke-WebRequest -Uri "$base$Path" -SkipHttpErrorCheck -MaximumRedirection 0
    }
    catch {
        throw "Request to $Path failed: $($_.Exception.Message)"
    }

    if ($response.StatusCode -ne $ExpectedStatus) {
        throw "$Path returned $($response.StatusCode); expected $ExpectedStatus."
    }

    $content = if ($response.Content -is [byte[]]) { [System.Text.Encoding]::UTF8.GetString($response.Content) } else { $response.Content }
    if ($ExpectedContent -and $content -notmatch [regex]::Escape($ExpectedContent)) {
        throw "$Path did not contain expected content: $ExpectedContent"
    }

    foreach ($header in $ExpectedHeaders.GetEnumerator()) {
        $actual = $response.Headers[$header.Key] -join ","
        if ($actual -notlike $header.Value) {
            throw "$Path header $($header.Key) was '$actual'; expected '$($header.Value)'."
        }
    }

    Write-Host "PASS $Path ($ExpectedStatus)"
    return $response
}

function Assert-Redirect {
    param(
        [string]$Path,
        [int]$ExpectedStatus,
        [string]$ExpectedLocation
    )

    $handler = [System.Net.Http.HttpClientHandler]::new()
    $handler.AllowAutoRedirect = $false
    $client = [System.Net.Http.HttpClient]::new($handler)

    try {
        $response = $client.GetAsync("$base$Path").GetAwaiter().GetResult()
        $statusCode = [int]$response.StatusCode
        $location = $response.Headers.Location.OriginalString

        if ($statusCode -ne $ExpectedStatus) {
            throw "$Path returned $statusCode; expected $ExpectedStatus."
        }

        if ($location -ne $ExpectedLocation) {
            throw "$Path redirected to '$location'; expected '$ExpectedLocation'."
        }

        Write-Host "PASS $Path ($ExpectedStatus -> $ExpectedLocation)"
    }
    finally {
        $client.Dispose()
        $handler.Dispose()
    }
}

function Invoke-FormPost {
    param(
        [string]$Path,
        [hashtable]$Fields,
        [string]$Origin
    )

    $handler = [System.Net.Http.HttpClientHandler]::new()
    $handler.AllowAutoRedirect = $false
    $client = [System.Net.Http.HttpClient]::new($handler)
    try {
        $pairs = [System.Collections.Generic.List[System.Collections.Generic.KeyValuePair[string, string]]]::new()
        foreach ($field in $Fields.GetEnumerator()) {
            $pairs.Add([System.Collections.Generic.KeyValuePair[string, string]]::new($field.Key, $field.Value))
        }
        $request = [System.Net.Http.HttpRequestMessage]::new([System.Net.Http.HttpMethod]::Post, "$base$Path")
        $request.Content = [System.Net.Http.FormUrlEncodedContent]::new($pairs)
        if ($Origin) {
            [void]$request.Headers.TryAddWithoutValidation("Origin", $Origin)
        }
        $response = $client.SendAsync($request).GetAwaiter().GetResult()
        return [pscustomobject]@{
            Status = [int]$response.StatusCode
            Body   = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        }
    }
    finally {
        $client.Dispose()
        $handler.Dispose()
    }
}

function Assert-Streaming {
    param(
        [string]$Path,
        [string]$FirstMarker,
        [string]$FinalMarker,
        [switch]$Gzip
    )

    $handler = [System.Net.Http.HttpClientHandler]::new()
    if ($Gzip) {
        $handler.AutomaticDecompression = [System.Net.DecompressionMethods]::GZip
    }
    $client = [System.Net.Http.HttpClient]::new($handler)
    $client.Timeout = [TimeSpan]::FromSeconds(60)
    # isbot() sends crawlers the fully rendered document; identify as a browser to get the streamed shell.
    [void]$client.DefaultRequestHeaders.UserAgent.TryParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0")
    $label = if ($Gzip) { "$Path (Accept-Encoding: gzip)" } else { $Path }

    try {
        $watch = [System.Diagnostics.Stopwatch]::StartNew()
        $response = $client.GetAsync("$base$Path", [System.Net.Http.HttpCompletionOption]::ResponseHeadersRead).GetAwaiter().GetResult()
        if ([int]$response.StatusCode -ne 200) {
            throw "$label returned $([int]$response.StatusCode); expected 200."
        }

        $stream = $response.Content.ReadAsStreamAsync().GetAwaiter().GetResult()
        $buffer = [byte[]]::new(8192)
        $text = [System.Text.StringBuilder]::new()
        $firstAt = $null
        while (($read = $stream.Read($buffer, 0, $buffer.Length)) -gt 0) {
            [void]$text.Append([System.Text.Encoding]::UTF8.GetString($buffer, 0, $read))
            if ($null -eq $firstAt -and $text.ToString().Contains($FirstMarker)) {
                $firstAt = $watch.Elapsed.TotalMilliseconds
            }
        }
        $endAt = $watch.Elapsed.TotalMilliseconds
        $body = $text.ToString()

        if ($null -eq $firstAt) {
            throw "$label never contained '$FirstMarker'."
        }
        if (-not $body.Contains($FinalMarker)) {
            throw "$label did not contain final marker '$FinalMarker'."
        }

        $gap = $endAt - $firstAt
        if ($gap -lt 1000) {
            throw "$label was buffered: first marker at $([int]$firstAt) ms, complete at $([int]$endAt) ms (gap $([int]$gap) ms < 1000 ms)."
        }

        Write-Host "PASS $label streamed (first marker $([int]$firstAt) ms, complete $([int]$endAt) ms)"
        return $body
    }
    finally {
        $client.Dispose()
        $handler.Dispose()
    }
}

# Pages, loaders, and error boundaries
[void](Assert-Response -Path "/" -ExpectedStatus 200 -ExpectedContent "React Router is running")
$first = Assert-Response -Path "/dynamic" -ExpectedStatus 200 -ExpectedContent "Dynamic server-rendered page" -ExpectedHeaders @{ "Cache-Control" = "no-store*" }
$second = Invoke-WebRequest -Uri "$base/dynamic"
$idPattern = 'data-testid="request-id">([^<]+)<'
if ([regex]::Match($first.Content, $idPattern).Groups[1].Value -eq [regex]::Match($second.Content, $idPattern).Groups[1].Value) {
    throw "/dynamic returned the same request ID twice; expected request-time rendering."
}
Write-Host "PASS /dynamic renders per request"
[void](Assert-Response -Path "/products/widget-1" -ExpectedStatus 200 -ExpectedContent "Widget 1")
[void](Assert-Response -Path "/products/unknown" -ExpectedStatus 404 -ExpectedContent "Product not found")
[void](Assert-Response -Path "/missing-page" -ExpectedStatus 404 -ExpectedContent "React Router page not found")
Assert-Redirect -Path "/legacy" -ExpectedStatus 301 -ExpectedLocation "/"
[void](Assert-Response -Path "/middleware-check" -ExpectedStatus 200 -ExpectedContent "Middleware check reached the route" -ExpectedHeaders @{
    "x-builder-apps-proxy" = "active"
})

# Static assets and resource routes
[void](Assert-Response -Path "/logo.svg" -ExpectedStatus 200 -ExpectedContent "<svg" -ExpectedHeaders @{ "Content-Type" = "image/svg+xml*" })
[void](Assert-Response -Path "/styles.css" -ExpectedStatus 200 -ExpectedContent ".site-header")
[void](Assert-Response -Path "/api/health" -ExpectedStatus 200 -ExpectedContent '"status":"ok"')
[void](Assert-Response -Path "/api/version" -ExpectedStatus 200 -ExpectedContent '"app":"react-router"')

# Prerendered route: react-router-serve's static middleware redirects to the trailing-slash directory.
Assert-Redirect -Path "/prerendered" -ExpectedStatus 301 -ExpectedLocation "/prerendered/"
[void](Assert-Response -Path "/prerendered/" -ExpectedStatus 200 -ExpectedContent "Prerendered at build time")
[void](Assert-Response -Path "/prerendered.data" -ExpectedStatus 200 -ExpectedContent "builtAt")

# Form actions: same-origin succeeds, cross-origin is rejected
[void](Assert-Response -Path "/form" -ExpectedStatus 200 -ExpectedContent "Form action")
$token = "verify-$([guid]::NewGuid().ToString('N').Substring(0, 12))"

$post = Invoke-FormPost -Path "/form" -Origin $origin -Fields @{ message = "$token-form"; via = "form" }
if ($post.Status -ne 200 -or -not $post.Body.Contains("Saved: $token-form")) {
    throw "Same-origin <Form> POST /form with Origin $origin returned $($post.Status); expected 200 with 'Saved: $token-form'. Body starts: $($post.Body.Substring(0, [Math]::Min(300, $post.Body.Length)))"
}
Write-Host "PASS POST /form same-origin (Origin $origin) -> 200"

$fetch = Invoke-FormPost -Path "/form.data" -Origin $origin -Fields @{ message = "$token-fetcher"; via = "fetcher" }
if ($fetch.Status -ne 200 -or -not $fetch.Body.Contains("Saved: $token-fetcher")) {
    throw "Same-origin fetcher POST /form.data returned $($fetch.Status); expected 200 with 'Saved: $token-fetcher'. Body: $($fetch.Body)"
}
Write-Host "PASS POST /form.data (useFetcher single-fetch) same-origin -> 200"

$list = Invoke-WebRequest -Uri "$base/form"
if (-not $list.Content.Contains("$token-form") -or -not $list.Content.Contains("$token-fetcher")) {
    throw "/form did not list the submitted messages."
}
Write-Host "PASS /form lists submitted messages"

$cross = Invoke-FormPost -Path "/form" -Origin "https://evil.example" -Fields @{ message = "$token-evil" }
if ($cross.Status -ne 400) {
    throw "Cross-origin POST /form returned $($cross.Status); expected 400 from React Router's built-in origin check."
}
Write-Host "PASS POST /form cross-origin (Origin https://evil.example) -> 400 (React Router built-in check)"

$crossFetch = Invoke-FormPost -Path "/form.data" -Origin "https://evil.example" -Fields @{ message = "$token-evil"; via = "fetcher" }
if ($crossFetch.Status -ne 400) {
    throw "Cross-origin POST /form.data returned $($crossFetch.Status); expected 400."
}
Write-Host "PASS POST /form.data cross-origin -> 400 (React Router built-in check)"

$noOrigin = Invoke-FormPost -Path "/form" -Fields @{ message = "$token-no-origin" }
if ($noOrigin.Status -ne 403 -or -not $noOrigin.Body.Contains("Cross-origin request rejected")) {
    throw "POST /form without Origin returned $($noOrigin.Status); expected 403 from the app-implemented check."
}
Write-Host "PASS POST /form without Origin -> 403 (app-implemented check)"

$after = Invoke-WebRequest -Uri "$base/form"
if ($after.Content.Contains("$token-evil") -or $after.Content.Contains("$token-no-origin")) {
    throw "A rejected submission was stored."
}
Write-Host "PASS rejected submissions were not stored"

# Streaming
[void](Assert-Streaming -Path "/streaming" -FirstMarker "Streaming shell rendered" -FinalMarker "Deferred section resolved")
[void](Assert-Streaming -Path "/streaming" -FirstMarker "Streaming shell rendered" -FinalMarker "Deferred section resolved" -Gzip)
$events = Assert-Streaming -Path "/api/stream" -FirstMarker "data: chunk 1" -FinalMarker "data: done"
$chunks = ([regex]::Matches($events, "data: chunk \d")).Count
if ($chunks -ne 5) {
    throw "/api/stream emitted $chunks chunks; expected 5."
}
Write-Host "PASS /api/stream emitted 5 chunks"
[void](Assert-Streaming -Path "/api/stream" -FirstMarker "data: chunk 1" -FinalMarker "data: done" -Gzip)

Write-Host "All React Router endpoint checks passed."

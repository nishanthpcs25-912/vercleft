from src.cleaner import build_unified_diff, clean_html, compute_hash, has_content_changed


def test_noise_changes_do_not_change_hash():
    page_v1 = """
    <html>
      <head><script>console.log("analytics-v1");</script></head>
      <body>
        <nav>Docs | Login | 2026</nav>
        <main>
          <h1>Pro Plan</h1>
          <p>Price: $20 / month</p>
        </main>
        <footer>Copyright 2026</footer>
      </body>
    </html>
    """
    page_v2 = """
    <html>
      <head><script>console.log("analytics-v99-new-hash");</script><style>body{color:red}</style></head>
      <body>
        <nav>Docs | Sign In | Banner Promo</nav>
        <main>
          <h1>Pro   Plan</h1>
          <p>Price: $20 / month</p>
        </main>
        <footer>Updated 5 mins ago</footer>
      </body>
    </html>
    """

    clean_v1 = clean_html(page_v1)
    clean_v2 = clean_html(page_v2)

    assert clean_v1 == clean_v2
    changed, new_hash = has_content_changed(compute_hash(clean_v1), clean_v2)
    assert changed is False
    assert len(new_hash) == 64


def test_pricing_hike_triggers_change_and_diff():
    old_clean = clean_html("<main><h1>Pro Plan</h1><p>Price: $20 / month</p></main>")
    new_clean = clean_html("<main><h1>Pro Plan</h1><p>Price: $29 / month</p></main>")

    old_hash = compute_hash(old_clean)
    changed, new_hash = has_content_changed(old_hash, new_clean)

    assert changed is True
    assert new_hash != old_hash

    diff = build_unified_diff(old_clean, new_clean)
    assert "-Price: $20 / month" in diff
    assert "+Price: $29 / month" in diff


def test_first_scan_always_triggers_change():
    clean = clean_html("<main><p>v15.0 Breaking Change: async cookies()</p></main>")
    changed, _ = has_content_changed(None, clean)
    assert changed is True
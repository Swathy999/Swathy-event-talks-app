from flask import Flask, jsonify, render_template, request
import urllib.request
import xml.etree.ElementTree as ET
import re
import html
import time

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache for release notes
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION_SECS = 300  # 5 minutes cache by default

def clean_html_to_text(html_content):
    """Converts HTML content to plain text for tweets."""
    # Remove HTML tags
    text = re.sub(r'<[^<]+?>', '', html_content)
    # Decode HTML entities
    text = html.unescape(text)
    # Replace multiple whitespaces/newlines with a single space
    text = re.sub(r'\s+', ' ', text)
    return text.strip()

def fetch_and_parse_feed(force_refresh=False):
    current_time = time.time()
    
    # Return cache if valid and not forced
    if not force_refresh and cache["data"] is not None and (current_time - cache["last_fetched"] < CACHE_DURATION_SECS):
        return cache["data"]
        
    try:
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) BigQueryReleaseNotesTracker/1.0'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
        
        root = ET.fromstring(xml_data)
        
        # Atom Namespace
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = root.findall('.//atom:entry', ns)
        
        parsed_updates = []
        # Regex to split HTML by <h3> tags
        h3_pattern = re.compile(r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)', re.DOTALL | re.IGNORECASE)
        
        for entry in entries:
            date_title = entry.find('atom:title', ns).text
            updated_time = entry.find('atom:updated', ns).text
            
            link_elem = entry.find('atom:link[@rel="alternate"]', ns)
            link_href = link_elem.attrib.get('href') if link_elem is not None else ""
            if not link_href:
                link_elem = entry.find('atom:link', ns)
                link_href = link_elem.attrib.get('href') if link_elem is not None else ""
            
            content_elem = entry.find('atom:content', ns)
            content_html = content_elem.text if content_elem is not None else ""
            
            # Find sub-updates in the HTML content
            matches = h3_pattern.findall(content_html)
            
            if matches:
                for idx, (category, body) in enumerate(matches):
                    category_clean = category.strip()
                    body_clean = body.strip()
                    
                    parsed_updates.append({
                        "id": f"{entry.find('atom:id', ns).text}#{idx}",
                        "date": date_title.strip() if date_title else "Unknown Date",
                        "updated": updated_time,
                        "link": link_href,
                        "category": category_clean,
                        "body_html": body_clean,
                        "body_text": clean_html_to_text(body_clean)
                    })
            else:
                # If there are no <h3> tags, parse the whole block as an "Update"
                parsed_updates.append({
                    "id": entry.find('atom:id', ns).text,
                    "date": date_title.strip() if date_title else "Unknown Date",
                    "updated": updated_time,
                    "link": link_href,
                    "category": "Update",
                    "body_html": content_html,
                    "body_text": clean_html_to_text(content_html)
                })
        
        # Update cache
        cache["data"] = parsed_updates
        cache["last_fetched"] = current_time
        return parsed_updates
        
    except Exception as e:
        print(f"Error fetching/parsing feed: {e}")
        # If fetch fails, return cached data if we have it, else raise
        if cache["data"] is not None:
            return cache["data"]
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        data = fetch_and_parse_feed(force_refresh=force_refresh)
        return jsonify({
            "status": "success",
            "count": len(data),
            "last_fetched": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(cache["last_fetched"])),
            "data": data
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)

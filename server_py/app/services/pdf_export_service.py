import io
from datetime import datetime
from xml.sax.saxutils import escape
import pytz
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.graphics.shapes import Drawing
from reportlab.graphics.charts.piecharts import Pie
from reportlab.graphics.charts.legends import Legend
from typing import List, Dict

def parse_user_agent(ua: str) -> str:
    if not ua:
        return "Unknown"
    
    ua_lower = ua.lower()
    os = "Unknown OS"
    if "windows" in ua_lower: os = "Windows"
    elif "mac os" in ua_lower or "macintosh" in ua_lower: os = "macOS"
    elif "android" in ua_lower: os = "Android"
    elif "iphone" in ua_lower or "ipad" in ua_lower: os = "iOS"
    elif "linux" in ua_lower: os = "Linux"
    
    browser = "Unknown Browser"
    if "edg" in ua_lower: browser = "Edge"
    elif "opr" in ua_lower or "opera" in ua_lower: browser = "Opera"
    elif "chrome" in ua_lower: browser = "Chrome"
    elif "firefox" in ua_lower: browser = "Firefox"
    elif "safari" in ua_lower and "chrome" not in ua_lower: browser = "Safari"
    
    if os == "Unknown OS" and browser == "Unknown Browser":
        return ua[:30] + "..." if len(ua) > 30 else ua
        
    return f"{browser} on {os}"

def _format_event_details(log: dict) -> str:
    """Format event properties into escaped ReportLab Paragraph markup."""
    props = log.get("properties")
    if not isinstance(props, dict):
        props = {}

    event = log.get("event_type", "")
    parts = []

    filter_val = props.get("filter_value")
    if filter_val is not None and str(filter_val).strip() != "":
        parts.append(f"<b>Filter:</b> {escape(str(filter_val))}")

    duration = props.get("duration_seconds")
    if event in ("page_view", "page_exit") and duration is not None:
        parts.append(f"<b>Dwell:</b> {escape(str(duration))}s")

    # Product search details
    query = props.get("query")
    if query is not None and str(query).strip() != "":
        parts.append(f"<b>Query:</b> {escape(str(query))}")

    results_count = props.get("results_count")
    if results_count is not None:
        parts.append(f"<b>Results:</b> {escape(str(results_count))}")

    trigger = props.get("trigger")
    if trigger is not None and str(trigger).strip() != "":
        parts.append(f"<b>Trigger:</b> {escape(str(trigger))}")

    top_results = props.get("top_results")
    if top_results:
        if isinstance(top_results, (list, tuple)):
            formatted_top = ", ".join(str(item) for item in top_results if item is not None)
        else:
            formatted_top = str(top_results)
        if formatted_top.strip():
            parts.append(f"<b>Top Results:</b> {escape(formatted_top)}")

    # Click / rage-click details
    click_count = props.get("click_count")
    if click_count is not None:
        parts.append(f"<b>Clicks:</b> {escape(str(click_count))}")

    text_val = props.get("text")
    if text_val is not None and str(text_val).strip() != "":
        parts.append(f"<b>Text:</b> {escape(str(text_val))}")

    aria_label = props.get("aria_label")
    if aria_label is not None and str(aria_label).strip() != "":
        parts.append(f"<b>Aria:</b> {escape(str(aria_label))}")

    tag_name = props.get("tagName")
    if tag_name is not None and str(tag_name).strip() != "":
        parts.append(f"<b>Tag:</b> {escape(str(tag_name))}")

    class_name = props.get("className")
    if isinstance(class_name, dict):
        class_name = class_name.get("baseVal") or ""
    if class_name is not None and str(class_name).strip() != "":
        parts.append(f"<b>Class:</b> {escape(str(class_name))}")

    return "<br/>".join(parts) if parts else "—"


def generate_behavior_logs_pdf(logs: List[dict], user_data: Dict[str, dict]) -> io.BytesIO:
    """
    Generate a highly refined, structured PDF report for user behavior logs with charts.
    """
    buffer = io.BytesIO()
    
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(A4),
        rightMargin=30, leftMargin=30,
        topMargin=30, bottomMargin=30
    )
    
    elements = []
    styles = getSampleStyleSheet()
    
    # Custom styles
    title_style = ParagraphStyle(
        'ReportTitle',
        parent=styles['Heading1'],
        fontSize=24,
        leading=28,
        textColor=colors.HexColor('#1e293b'),
        spaceAfter=15,
        alignment=1 # Center
    )
    
    subtitle_style = ParagraphStyle(
        'ReportSubtitle',
        parent=styles['Normal'],
        fontSize=12,
        leading=15,
        textColor=colors.HexColor('#64748b'),
        spaceAfter=25,
        alignment=1
    )
    
    user_header_style = ParagraphStyle(
        'UserHeader',
        parent=styles['Heading2'],
        fontSize=16,
        leading=20,
        textColor=colors.HexColor('#4f46e5'),
        spaceBefore=20,
        spaceAfter=6,
        wordWrap='CJK',
        keepWithNext=True
    )
    
    mini_summary_style = ParagraphStyle(
        'MiniSummary',
        parent=styles['Normal'],
        fontSize=10,
        leading=14,
        textColor=colors.HexColor('#64748b'),
        spaceAfter=12,
        keepWithNext=True
    )
    
    header_cell_style = ParagraphStyle(
        'HeaderCell',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=8.5,
        leading=10,
        textColor=colors.HexColor('#1e293b')
    )

    cell_style = ParagraphStyle(
        'NormalCell',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=8,
        leading=10,
        textColor=colors.HexColor('#334155'),
        wordWrap='CJK'
    )
    
    ist = pytz.timezone('Asia/Kolkata')
    
    # Title Page / Header
    elements.append(Paragraph("User Behavior Analytics Report", title_style))
    generated_time = datetime.now(ist).strftime("%B %d, %Y at %I:%M %p")
    elements.append(Paragraph(f"Generated on: {generated_time} (IST)", subtitle_style))
    
    # Group logs by user email and overall stats
    grouped_logs = {}
    overall_event_counts = {}
    
    for log in logs:
        email = log.get('user_email')
        evt = log.get('event_type', 'unknown')
        
        overall_event_counts[evt] = overall_event_counts.get(evt, 0) + 1
        
        if not email:
            continue
        if email not in grouped_logs:
            grouped_logs[email] = []
        grouped_logs[email].append(log)
    
    sorted_emails = sorted(grouped_logs.keys())
    
    # Executive Summary
    total_active_users = len(sorted_emails)
    total_registered_users = len(user_data)
    total_stores_connected = sum(1 for u in user_data.values() if u.get('stores_connected'))
    total_ads_connected = sum(1 for u in user_data.values() if u.get('ads_connected'))
    total_actions = sum(len(ulogs) for ulogs in grouped_logs.values())
    
    summary_style = ParagraphStyle('Summary', parent=styles['Normal'], fontSize=12, spaceAfter=15)
    elements.append(Paragraph("<b>Executive Summary</b>", styles['Heading2']))
    elements.append(Paragraph(f"Total Registered Users: <b>{total_registered_users}</b>", summary_style))
    elements.append(Paragraph(f"Total Unique Active Users: <b>{total_active_users}</b>", summary_style))
    elements.append(Paragraph(f"Total Stores Connected: <b>{total_stores_connected}</b>", summary_style))
    elements.append(Paragraph(f"Total Ads Connected: <b>{total_ads_connected}</b>", summary_style))
    elements.append(Paragraph(f"Total Logged Actions: <b>{total_actions}</b>", summary_style))
    
    # Pie Chart for overall event breakdown
    if overall_event_counts:
        d = Drawing(700, 200)
        pie = Pie()
        pie.x = 140
        pie.y = 20
        pie.width = 160
        pie.height = 160
        
        data = []
        labels = []
        for k, v in overall_event_counts.items():
            data.append(v)
            labels.append(f"{k} ({v})")
            
        pie.data = data
        pie.labels = labels
        pie.slices.strokeWidth = 0.5
        
        # Add legend
        legend = Legend()
        legend.x = 340
        legend.y = 165
        legend.dx = 8
        legend.dy = 8
        legend.fontName = 'Helvetica'
        legend.fontSize = 10
        legend.boxAnchor = 'nw'
        legend.columnMaximum = 10
        legend.strokeWidth = 1
        legend.strokeColor = colors.black
        legend.deltax = 120
        legend.deltay = 12
        legend.autoXPadding = 5
        legend.yGap = 2
        legend.dxTextSpace = 6
        legend.alignment = 'right'
        
        legend.colorNamePairs = [(pie.slices[i].fillColor, labels[i]) for i in range(len(data))]
        pie.labels = [] 
        
        d.add(pie)
        d.add(legend)
        elements.append(d)
        elements.append(Spacer(1, 20))
        
    elements.append(PageBreak())
    
    # All Users Details Section
    elements.append(Paragraph("<b>All Users Summary</b>", styles['Heading2']))
    users_table_data = [[
        Paragraph(h, header_cell_style)
        for h in ["Name", "Email", "Tier", "Status", "AI Chat", "Analysis", "SOV", "Store", "Ads", "Joined Date"]
    ]]
    for email, u_info in user_data.items():
        name = u_info.get("name", "Unknown User")
        tier = str(u_info.get("tier", "free")).capitalize()
        if not u_info.get("is_active", True):
            status = "Deleted"
        else:
            status = "Verified" if u_info.get("is_verified") else "Pending"
        ai_used = str(u_info.get("ai_chat_used", 0))
        analysis_used = str(u_info.get("analysis_used", 0))
        sov_used = str(u_info.get("sov_used", 0))
        store_conn = "Yes" if u_info.get("stores_connected") else "No"
        ads_conn = "Yes" if u_info.get("ads_connected") else "No"
        joined = u_info.get("created_at", "Unknown")
        if joined != "Unknown":
            try:
                # Handle potential +00:00 or missing timezone
                ts_str = str(joined).replace('Z', '+00:00')
                dt = datetime.fromisoformat(ts_str)
                joined = dt.strftime("%b %d, %Y")
            except:
                joined = str(joined)[:10]
        users_table_data.append([
            Paragraph(escape(str(name)), cell_style),
            Paragraph(escape(str(email)), cell_style),
            Paragraph(escape(tier), cell_style),
            Paragraph(escape(status), cell_style),
            ai_used,
            analysis_used,
            sov_used,
            store_conn,
            ads_conn,
            Paragraph(escape(str(joined)), cell_style),
        ])
        
    u_col_widths = [130, 195, 55, 55, 50, 55, 42, 42, 42, 84]
    u_table = Table(users_table_data, colWidths=u_col_widths, repeatRows=1, splitInRow=1)
    u_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#f1f5f9')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.HexColor('#1e293b')),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 8.5),
        ('TOPPADDING', (0, 0), (-1, 0), 7),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 7),
        ('LEFTPADDING', (0, 0), (-1, -1), 4),
        ('RIGHTPADDING', (0, 0), (-1, -1), 4),
        ('TOPPADDING', (0, 1), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 4),
        ('BACKGROUND', (0, 1), (-1, -1), colors.white),
        ('TEXTCOLOR', (0, 1), (-1, -1), colors.HexColor('#334155')),
        ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
        ('FONTSIZE', (0, 1), (-1, -1), 8),
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
    ]))
    for i in range(2, len(users_table_data), 2):
        u_table.setStyle(TableStyle([('BACKGROUND', (0, i), (-1, i), colors.HexColor('#f8fafc'))]))
        
    elements.append(u_table)
    elements.append(PageBreak())
    # Event Colors mapping
    event_colors = {
        'page_view': '#2563eb', # Blue
        'rage_click': '#dc2626', # Red
        'element_click': '#059669', # Green
        'page_exit': '#d97706', # Orange
        'product_search': '#7c3aed', # Purple
    }
    
    # Build tables for each user
    for idx, email in enumerate(sorted_emails):
        u_logs = grouped_logs[email]
        u_info = user_data.get(email, {"name": "Unknown User", "id": "N/A"})
        
        name = u_info["name"]
        u_id = u_info["id"]
        
        # Calculate mini-summary
        u_counts = {}
        for l in u_logs:
            et = l.get('event_type', 'unknown')
            u_counts[et] = u_counts.get(et, 0) + 1
            
        rc = u_counts.get('rage_click', 0)
        pv = u_counts.get('page_view', 0)
        cl = u_counts.get('element_click', 0)
        
        header_text = f"{escape(str(name))} (ID: {escape(str(u_id))}) - {escape(str(email))}"
        elements.append(Paragraph(header_text, user_header_style))
        
        summary_text = f"<b>Total Events:</b> {len(u_logs)} &nbsp;|&nbsp; <b>Page Views:</b> {pv} &nbsp;|&nbsp; <b>Clicks:</b> {cl} &nbsp;|&nbsp; <b>Rage Clicks:</b> {rc}"
        if rc > 0:
            summary_text += f" &nbsp;|&nbsp; <font color='red'><b>Requires Attention ({rc} rage clicks)</b></font>"
            
        elements.append(Paragraph(summary_text, mini_summary_style))
        
        # Table Header
        table_data = [[
            Paragraph(h, header_cell_style)
            for h in ["Date", "Time", "Event Type", "IP Address", "Page Path", "Track ID", "Filter / Event Details", "Device / Browser"]
        ]]
        
        # Sort logs chronologically for this user
        u_logs.sort(key=lambda x: x.get('created_at', ''))
        
        for log in u_logs:
            ts = log.get('created_at', '')
            try:
                dt = datetime.fromisoformat(str(ts))
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=pytz.utc)
                dt = dt.astimezone(ist)
                date_str = dt.strftime("%b %d, %Y")
                time_str = dt.strftime("%I:%M:%S %p")
            except Exception:
                ts_str = str(ts)[:19].replace('T', ' ')
                date_str = ts_str.split(' ')[0] if ' ' in ts_str else ts_str
                time_str = ts_str.split(' ')[1] if ' ' in ts_str else ''
            
            event = log.get('event_type', '')
            ip = log.get('ip_address') or '—'
            path = log.get('page_path', '')
            ua = log.get('user_agent', '')
            parsed_ua = parse_user_agent(ua)
            props = log.get('properties') if isinstance(log.get('properties'), dict) else {}
            track_id = props.get('track_id') or props.get('id') or '—'
            details_markup = _format_event_details(log)
            
            p_date = Paragraph(escape(date_str), cell_style)
            p_time = Paragraph(escape(time_str), cell_style)
            p_ip = Paragraph(escape(str(ip)), cell_style)
            p_path = Paragraph(escape(str(path)), cell_style)
            p_track = Paragraph(escape(str(track_id)), cell_style)
            p_details = Paragraph(details_markup, cell_style)
            p_ua = Paragraph(escape(parsed_ua), cell_style)
            
            # Color event
            evt_color = event_colors.get(event, '#475569')
            p_event = Paragraph(f'<font color="{evt_color}"><b>{escape(str(event))}</b></font>', cell_style)
            
            table_data.append([p_date, p_time, p_event, p_ip, p_path, p_track, p_details, p_ua])
            
        # Table Styling
        col_widths = [57, 58, 74, 72, 116, 98, 203, 88]
        t = Table(table_data, colWidths=col_widths, repeatRows=1, splitInRow=1)
        
        t.setStyle(TableStyle([
            ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#f1f5f9')),
            ('TEXTCOLOR', (0, 0), (-1, 0), colors.HexColor('#1e293b')),
            ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
            ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
            ('FONTSIZE', (0, 0), (-1, 0), 9),
            ('BOTTOMPADDING', (0, 0), (-1, 0), 8),
            ('TOPPADDING', (0, 0), (-1, 0), 8),
            ('LEFTPADDING', (0, 0), (-1, -1), 4),
            ('RIGHTPADDING', (0, 0), (-1, -1), 4),
            ('TOPPADDING', (0, 1), (-1, -1), 4),
            ('BOTTOMPADDING', (0, 1), (-1, -1), 4),
            ('BACKGROUND', (0, 1), (-1, -1), colors.white),
            ('TEXTCOLOR', (0, 1), (-1, -1), colors.HexColor('#334155')),
            ('FONTNAME', (0, 1), (-1, -1), 'Helvetica'),
            ('FONTSIZE', (0, 1), (-1, -1), 8),
            ('VALIGN', (0, 0), (-1, -1), 'TOP'),
            ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#e2e8f0')),
            # Alternating row colors
            * [('BACKGROUND', (0, i), (-1, i), colors.HexColor('#f8fafc')) for i in range(2, len(table_data), 2)]
        ]))
        
        elements.append(t)
        elements.append(Spacer(1, 30))
        
    doc.build(elements)
    buffer.seek(0)
    return buffer

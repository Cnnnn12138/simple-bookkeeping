"""简易记账 - 桌面应用入口"""
import os
import sys
import webview

def resource_path(relative_path):
    """获取资源文件路径，兼容 PyInstaller 打包"""
    if hasattr(sys, '_MEIPASS'):
        return os.path.join(sys._MEIPASS, relative_path)
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), relative_path)

def main():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    # PyInstaller 模式下资源在 _MEIPASS 中
    if hasattr(sys, '_MEIPASS'):
        base_dir = sys._MEIPASS

    with open(os.path.join(base_dir, 'index.html'), 'r', encoding='utf-8') as f:
        html = f.read()

    with open(os.path.join(base_dir, 'styles.css'), 'r', encoding='utf-8') as f:
        css = f.read()

    with open(os.path.join(base_dir, 'app.js'), 'r', encoding='utf-8') as f:
        js = f.read()

    # 内联 CSS：替换 <link> 标签
    html = html.replace(
        '<link rel="stylesheet" href="styles.css">',
        f'<style>{css}</style>'
    )

    # 内联 JS：替换 <script src> 标签
    html = html.replace(
        '<script src="app.js"></script>',
        f'<script>{js}</script>'
    )

    # 给 Chart.js CDN 添加 defer，避免网络问题阻塞页面
    html = html.replace(
        '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>',
        '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js" defer></script>'
    )

    # 创建桌面窗口
    webview.create_window(
        title='简易记账',
        html=html,
        width=480,
        height=820,
        resizable=True,
        text_select=True,
    )

    webview.start()

if __name__ == '__main__':
    main()

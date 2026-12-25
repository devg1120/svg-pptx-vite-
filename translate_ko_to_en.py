import sys
import re
import time
import json
from pathlib import Path
#from deep_translator import MyMemoryTranslator
from deep_translator import MyMemoryTranslator

# ==========================================
# 設定項目
# ==========================================
EXCLUDE_DIRS = {".git", ".svn", "node_modules", "__pycache__", ".venv", "venv"}
CACHE_FILE = Path("_translation_cache.json")  # 翻訳キャッシュの保存先（途中再開用）
REQUEST_INTERVAL = 0.5  # 1リクエストごとの待機時間（秒）※1秒5回制限対策

# ハングル（韓国語）を検出する正規表現
HANGUL_PATTERN = re.compile(r'[가-힣ㄱ-ㅎㅏ-ㅣ]+(?:[\s\.,!?~-]+[가-힣ㄱ-ㅎㅏ-ㅣ]+)*')

def load_cache() -> dict:
    """保存された翻訳キャッシュを読み込む"""
    if CACHE_FILE.exists():
        try:
            return json.loads(CACHE_FILE.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}

def save_cache(cache: dict):
    """翻訳キャッシュをファイルに保存する"""
    CACHE_FILE.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")

def translate_with_retry(ko_text: str, translator: MyMemoryTranslator, max_retries: int = 5) -> str:
    """レート制限エラー時に待機してリトライする翻訳関数"""
    for attempt in range(max_retries):
        try:
            time.sleep(REQUEST_INTERVAL)  # 連続リクエストを防ぐための基本待機
            return translator.translate(ko_text)
        except Exception as e:
            wait_time = (attempt + 1) * 5  # 5秒, 10秒, 15秒...と待機時間を延ばす
            print(f"  [制限待機] エラー発生のため {wait_time}秒 待機後にリトライします ({attempt + 1}/{max_retries})...")
            time.sleep(wait_time)
    
    print(f"  [失敗] リトライ上限に達しました: {ko_text}")
    return ko_text

def translate_korean_in_text(text: str, translator: MyMemoryTranslator, cache: dict) -> tuple[str, bool]:
    """テキスト内の韓国語部分を置換する（キャッシュ更新の有無も返す）"""
    cache_updated = False

    def replace_match(match):
        nonlocal cache_updated
        ko_text = match.group(0)
        
        if ko_text in cache:
            return cache[ko_text]
        
        en_text = translate_with_retry(ko_text, translator)
        if en_text != ko_text:
            cache[ko_text] = en_text
            cache_updated = True
            print(f"  [翻訳] {ko_text} -> {en_text}")
        return en_text

    new_text = HANGUL_PATTERN.sub(replace_match, text)
    return new_text, cache_updated

def process_directory(target_dir_str: str):
    target_path = Path(target_dir_str)
    
    if not target_path.exists() or not target_path.is_dir():
        print(f"エラー: 指定されたディレクトリ '{target_dir_str}' が見つからないか、フォルダではありません。")
        sys.exit(1)

    #translator = MyMemoryTranslator(source='ko', target='en')
    translator = MyMemoryTranslator(source='ko-KR', target='en-GB')
    translation_cache = load_cache()
    print(f"キャッシュ読み込み完了: {len(translation_cache)} 件")
    print(f"対象ディレクトリ: {target_path.resolve()}\n")

    for file_path in target_path.rglob("*"):
        if any(part in EXCLUDE_DIRS for part in file_path.parts):
            continue

        if file_path.is_file():
            try:
                content = file_path.read_text(encoding="utf-8")
                
                if HANGUL_PATTERN.search(content):
                    print(f"処理中（上書き）: {file_path}")
                    new_content, cache_updated = translate_korean_in_text(content, translator, translation_cache)
                    
                    # ファイルに上書き保存
                    file_path.write_text(new_content, encoding="utf-8")
                    
                    # キャッシュが更新されていればファイルにも保存
                    if cache_updated:
                        save_cache(translation_cache)

            except UnicodeDecodeError:
                pass
            except KeyboardInterrupt:
                print("\nユーザーによって中断されました。現在のキャッシュを保存して終了します。")
                save_cache(translation_cache)
                sys.exit(0)
            except Exception as e:
                print(f"  [エラー] ファイル処理中に問題が発生しました ({file_path}): {e}")

    print("\nすべての処理が完了しました。")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("使い方: python translate_ko_to_en.py <対象ディレクトリパス>")
        sys.exit(1)
        
    target_dir = sys.argv[1]
    process_directory(target_dir)

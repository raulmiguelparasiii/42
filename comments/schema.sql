-- Run once on the COMMENTS_DB D1 database. No expiration.
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT OR IGNORE INTO settings VALUES ('enabled','0');
CREATE TABLE IF NOT EXISTS comments (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 author TEXT NOT NULL, nickname TEXT NOT NULL, body TEXT NOT NULL,
 created_at INTEGER NOT NULL, parent_id INTEGER REFERENCES comments(id),
 path TEXT NOT NULL DEFAULT '', depth INTEGER NOT NULL DEFAULT 0,
 tags TEXT NOT NULL CHECK(json_valid(tags)),
 exact_key TEXT NOT NULL, word_key TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL,
 withdrawn INTEGER NOT NULL DEFAULT 0 CHECK(withdrawn IN (0,1)),
 submission TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS comments_author ON comments(author,id);
CREATE INDEX IF NOT EXISTS comments_visible ON comments(withdrawn,id);
CREATE INDEX IF NOT EXISTS comments_parent ON comments(parent_id,id);
CREATE INDEX IF NOT EXISTS comments_path ON comments(path);
CREATE INDEX IF NOT EXISTS comments_updated ON comments(updated_at,id);
CREATE TABLE IF NOT EXISTS edits (
 comment_id INTEGER NOT NULL REFERENCES comments(id),
 revision INTEGER NOT NULL, created_at INTEGER NOT NULL,
 strikes TEXT NOT NULL CHECK(json_valid(strikes)), addition TEXT NOT NULL,
 PRIMARY KEY(comment_id,revision)
);
CREATE TABLE IF NOT EXISTS comment_tags (
 tag TEXT COLLATE BINARY NOT NULL, comment_id INTEGER NOT NULL REFERENCES comments(id),
 author TEXT NOT NULL, exact_key TEXT NOT NULL, word_key TEXT NOT NULL,
 cluster INTEGER NOT NULL, PRIMARY KEY(tag,comment_id)
);
CREATE INDEX IF NOT EXISTS tag_comment ON comment_tags(comment_id);
CREATE INDEX IF NOT EXISTS tag_author ON comment_tags(tag,author,cluster);
CREATE INDEX IF NOT EXISTS tag_exact ON comment_tags(tag,exact_key,cluster);
CREATE INDEX IF NOT EXISTS tag_words ON comment_tags(tag,word_key,cluster);
CREATE INDEX IF NOT EXISTS tag_cluster ON comment_tags(tag,cluster,comment_id);
CREATE TABLE IF NOT EXISTS tag_counts (tag TEXT COLLATE BINARY PRIMARY KEY, count INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS tag_count_order ON tag_counts(count DESC,tag);
CREATE TABLE IF NOT EXISTS tag_clusters (
 tag TEXT COLLATE BINARY NOT NULL, cluster INTEGER NOT NULL, count INTEGER NOT NULL,
 PRIMARY KEY(tag,cluster)
);
CREATE INDEX IF NOT EXISTS tag_clusters_order ON tag_clusters(tag,count DESC,cluster);
CREATE TABLE IF NOT EXISTS limits (bucket INTEGER NOT NULL, key TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(bucket,key));
CREATE TRIGGER IF NOT EXISTS tag_cluster_count_add AFTER INSERT ON comment_tags BEGIN
 INSERT INTO tag_counts(tag,count) VALUES(NEW.tag,1) ON CONFLICT(tag) DO UPDATE SET count=count+1;
 INSERT INTO tag_clusters(tag,cluster,count) VALUES(NEW.tag,NEW.cluster,1) ON CONFLICT(tag,cluster) DO UPDATE SET count=count+1;
 -- Union the clusters linked by this comment. Unchanged groups are not rewritten.
 UPDATE comment_tags SET cluster=(
   SELECT MIN(cluster) FROM comment_tags WHERE tag=NEW.tag AND
    (author=NEW.author OR exact_key=NEW.exact_key OR (NEW.word_key<>'' AND word_key=NEW.word_key))
 ) WHERE tag=NEW.tag AND cluster IN (
   SELECT cluster FROM comment_tags WHERE tag=NEW.tag AND
    (author=NEW.author OR exact_key=NEW.exact_key OR (NEW.word_key<>'' AND word_key=NEW.word_key))
 ) AND cluster<>(
   SELECT MIN(cluster) FROM comment_tags WHERE tag=NEW.tag AND
    (author=NEW.author OR exact_key=NEW.exact_key OR (NEW.word_key<>'' AND word_key=NEW.word_key))
 );
END;
CREATE TRIGGER IF NOT EXISTS tag_cluster_count_move AFTER UPDATE OF cluster ON comment_tags WHEN OLD.cluster<>NEW.cluster BEGIN
 UPDATE tag_clusters SET count=count-1 WHERE tag=OLD.tag AND cluster=OLD.cluster;
 DELETE FROM tag_clusters WHERE tag=OLD.tag AND cluster=OLD.cluster AND count=0;
 INSERT INTO tag_clusters(tag,cluster,count) VALUES(NEW.tag,NEW.cluster,1) ON CONFLICT(tag,cluster) DO UPDATE SET count=count+1;
END;
CREATE TRIGGER IF NOT EXISTS comment_insert AFTER INSERT ON comments BEGIN
 UPDATE comments SET path=COALESCE((SELECT path||'/' FROM comments WHERE id=NEW.parent_id),'')||printf('%016d',NEW.id),
 depth=COALESCE((SELECT depth+1 FROM comments WHERE id=NEW.parent_id),0) WHERE id=NEW.id;
 INSERT INTO comment_tags(tag,comment_id,author,exact_key,word_key,cluster)
 SELECT value,NEW.id,NEW.author,NEW.exact_key,NEW.word_key,NEW.id FROM json_each(NEW.tags);
END;
CREATE TRIGGER IF NOT EXISTS comment_edit AFTER INSERT ON edits BEGIN
 UPDATE comments SET revision=NEW.revision,updated_at=NEW.created_at WHERE id=NEW.comment_id;
END;

-- A withdrawal removes the text and all tags, retaining only the irreversible
-- historical ordering and reply relation so that earlier messages cannot be
-- unlocked by deleting newer ones or withdrawing a reply.
CREATE TRIGGER IF NOT EXISTS comment_parent_guard BEFORE INSERT ON comments
WHEN NEW.parent_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM comments WHERE id=NEW.parent_id AND withdrawn=0)
BEGIN SELECT RAISE(ABORT,'Reply unavailable'); END;
CREATE TRIGGER IF NOT EXISTS comment_edit_guard BEFORE INSERT ON edits
WHEN NOT EXISTS(SELECT 1 FROM comments WHERE id=NEW.comment_id AND withdrawn=0)
BEGIN SELECT RAISE(ABORT,'Comment unavailable'); END;
CREATE TRIGGER IF NOT EXISTS comment_withdraw_guard BEFORE UPDATE OF withdrawn ON comments
WHEN NEW.withdrawn<>OLD.withdrawn AND (
 OLD.withdrawn=1 OR EXISTS(SELECT 1 FROM comments WHERE parent_id=OLD.id)
 OR EXISTS(SELECT 1 FROM comments WHERE author=OLD.author AND id>OLD.id)
)
BEGIN SELECT RAISE(ABORT,'Comment cannot be withdrawn'); END;
CREATE TRIGGER IF NOT EXISTS tag_cluster_count_delete AFTER DELETE ON comment_tags BEGIN
 UPDATE tag_counts SET count=count-1 WHERE tag=OLD.tag;
 DELETE FROM tag_counts WHERE tag=OLD.tag AND count=0;
 UPDATE tag_clusters SET count=count-1 WHERE tag=OLD.tag AND cluster=OLD.cluster;
 DELETE FROM tag_clusters WHERE tag=OLD.tag AND cluster=OLD.cluster AND count=0;
 -- Removing a connecting comment may split its component. Recompute only the
 -- affected cluster, never joining through a withdrawn message.
 UPDATE comment_tags SET cluster=(
   WITH RECURSIVE reachable(id) AS (
     SELECT comment_tags.comment_id
     UNION
     SELECT b.comment_id FROM reachable r
     JOIN comment_tags a ON a.tag=OLD.tag AND a.comment_id=r.id
     JOIN comment_tags b ON b.tag=OLD.tag AND
       (a.author=b.author OR a.exact_key=b.exact_key OR (a.word_key<>'' AND a.word_key=b.word_key))
   ) SELECT MIN(id) FROM reachable
 ) WHERE tag=OLD.tag AND cluster=OLD.cluster;
END;
CREATE TRIGGER IF NOT EXISTS comment_withdraw AFTER UPDATE OF withdrawn ON comments
WHEN OLD.withdrawn=0 AND NEW.withdrawn=1
BEGIN
 DELETE FROM comment_tags WHERE comment_id=OLD.id;
 DELETE FROM edits WHERE comment_id=OLD.id;
 UPDATE comments SET body='',nickname='',tags='[]',exact_key='',word_key='',revision=0 WHERE id=OLD.id;
 UPDATE comments SET updated_at=NEW.updated_at WHERE id=OLD.parent_id;
END;

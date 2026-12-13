from django.core.management.base import BaseCommand

from ai_assistant.vectorstore import delete_post, index_post
from post.models import Post


class Command(BaseCommand):
    help = "Re-indexes all published posts into the AI index (Chroma)."

    def add_arguments(self, parser):
        # --post-id 5: if you want to reindex only a single post
        parser.add_argument("--post-id", type=int, help="Reindex only the post with this ID")

    def handle(self, *args, **options):
        posts = Post.objects.select_related("category")
        if options["post_id"]:
            posts = posts.filter(pk=options["post_id"])

        total_posts = 0
        total_chunks = 0
        failed = 0

        for post in posts.iterator():
            try:
                # if index_post is a draft, it only removes the old index (0 chunks)
                chunks = index_post(post)
            except Exception as exc:
                failed += 1
                self.stderr.write(self.style.ERROR(f"FAIL  {post.slug}: {exc}"))
                continue

            if post.status == "published":
                total_posts += 1
                total_chunks += chunks
                self.stdout.write(f"OK    {post.slug}  ({chunks} chunks)")
            else:
                self.stdout.write(f"SKIP  {post.slug}  (draft, removed from index)")

        # Clean up posts that were deleted from the DB but still remain in the index
        if not options["post_id"]:
            from ai_assistant.vectorstore import get_store

            indexed_ids = {m["post_id"] for m in get_store().get()["metadatas"]}
            existing_ids = set(Post.objects.values_list("id", flat=True))
            for orphan in indexed_ids - existing_ids:
                delete_post(orphan)
                self.stdout.write(f"CLEAN orphan post_id={orphan}")

        self.stdout.write(
            self.style.SUCCESS(
                f"Done: {total_posts} posts, {total_chunks} chunks indexed, {failed} failed."
            )
        )
import UserProfileCard from "../components/UserProfileCard";
import { render, screen, fireEvent } from "@testing-library/react";

describe("UserProfileCard", () => {
  const mockProps = {
    name: "John Doe",
    communityTag: "@johndoe",
    bio: "This is a bio.",
    profileImage: "https://example.com/profile.jpg",
    stats: { posts: 10, followers: 100, following: 50 },
    isEditing: false,
    onFieldChange: () => {},
  };

  test("renders user profile information correctly", () => {
    render(<UserProfileCard {...mockProps} />);
    expect(screen.getByText("John Doe")).toBeInTheDocument();
    expect(screen.getByText("@johndoe")).toBeInTheDocument();
    expect(screen.getByText("This is a bio.")).toBeInTheDocument();
    expect(screen.getByText("POSTS")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("FOLLOWERS")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(screen.getByText("FOLLOWING")).toBeInTheDocument();
    expect(screen.getByText("50")).toBeInTheDocument();
  });

  test("renders default dash values when stats are null", () => {
    const nullStatsProps = { ...mockProps, stats: { posts: null, followers: null, following: null } };
    render(<UserProfileCard {...nullStatsProps} />);
    const dashes = screen.getAllByText("-");
    expect(dashes).toHaveLength(3);
  });

  test("renders initials when there is no profile image", () => {
    render(<UserProfileCard {...mockProps} profileImage="" />);
    expect(screen.getByText("JD")).toBeInTheDocument();
  });

  test("renders input fields when isEditing is true", () => {
    const editingProps = { ...mockProps, isEditing: true };
    render(<UserProfileCard {...editingProps} />);
    expect(screen.getByDisplayValue("John Doe")).toBeInTheDocument();
    expect(screen.getByDisplayValue("@johndoe")).toBeInTheDocument();
    expect(screen.getByDisplayValue("This is a bio.")).toBeInTheDocument();
  });

  test("calls onFieldChange when user types in name, username, and bio inputs", () => {
    const onFieldChange = vi.fn();
    render(<UserProfileCard {...mockProps} isEditing onFieldChange={onFieldChange} />);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Jane Doe" } });
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "@jane" } });
    fireEvent.change(screen.getByLabelText("Bio"), { target: { value: "Updated bio" } });
    expect(onFieldChange).toHaveBeenCalledWith("name", "Jane Doe");
    expect(onFieldChange).toHaveBeenCalledWith("communityTag", "@jane");
    expect(onFieldChange).toHaveBeenCalledWith("bio", "Updated bio");
  });

  test("calls onAvatarChange with the chosen file", () => {
    const onAvatarChange = vi.fn();
    const file = new File(["x"], "me.png", { type: "image/png" });
    const { container } = render(<UserProfileCard {...mockProps} isEditing onAvatarChange={onAvatarChange} />);
    fireEvent.change(container.querySelector("#avatar-file-input"), { target: { files: [file] } });
    expect(onAvatarChange).toHaveBeenCalledWith(file);
  });

  test("followers and following open their lists when handlers are given", () => {
    const onShowFollowers = vi.fn();
    const onShowFollowing = vi.fn();
    render(<UserProfileCard {...mockProps} onShowFollowers={onShowFollowers} onShowFollowing={onShowFollowing} />);
    fireEvent.click(screen.getByRole("button", { name: /followers/i }));
    fireEvent.click(screen.getByRole("button", { name: /following/i }));
    expect(onShowFollowers).toHaveBeenCalledTimes(1);
    expect(onShowFollowing).toHaveBeenCalledTimes(1);
  });

  test("stats are plain text without handlers", () => {
    render(<UserProfileCard {...mockProps} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  test("shows the agent badge and personality for AI agents", () => {
    render(
      <UserProfileCard
        {...mockProps}
        isAgent
        personality={{ archetype: "The Grumpy Skeptic", description: "Doubts every hot take." }}
      />
    );
    expect(screen.getByText("AI agent")).toBeInTheDocument();
    expect(screen.getByText("The Grumpy Skeptic")).toBeInTheDocument();
    expect(screen.getByText(/Doubts every hot take/)).toBeInTheDocument();
  });
});
